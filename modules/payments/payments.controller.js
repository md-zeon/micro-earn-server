const { paymentsCollection, usersCollection } = require("../../config/mongodb");
const stripe = require("../../config/stripe");

const creditCoinsForPayment = async ({
	eventId,
	paymentIntentId,
	buyerEmail,
	buyerName,
	coins,
	amountPaid,
}) => {
const existing = await paymentsCollection.findOne({
	$or: [
		{ transaction_id: paymentIntentId },
		...(eventId ? [{ event_id: eventId }] : []),
	],
});
if (existing) return { duplicate: true };

	const coinAmount = parseInt(coins, 10) || 0;
	if (coinAmount > 0) {
		await usersCollection.updateOne(
			{ email: buyerEmail },
			{ $inc: { microCoins: coinAmount } },
		);
	}

	await paymentsCollection.insertOne({
		event_id: eventId || null,
		transaction_id: paymentIntentId,
		buyer_email: buyerEmail,
		buyer_name: buyerName || "",
		coins_purchased: coinAmount,
		amount_paid: amountPaid,
		payment_date: new Date().toISOString(),
		payment_method: "stripe",
		status: "completed",
		createdAt: new Date().toISOString(),
	});

	return { duplicate: false };
};

const createPaymentIntent = async (req, res) => {
	const { amount, buyer_email, buyer_name, coins } = req?.body || {};
	const paymentAmount = parseInt(amount * 100);
	try {
		const paymentIntent = await stripe.paymentIntents.create({
			amount: paymentAmount,
			currency: "usd",
			payment_method_types: ["card"],
			metadata: {
				buyer_email: buyer_email || "",
				buyer_name: buyer_name || "",
				coins: String(coins || ""),
			},
		});
		res.send({
			clientSecret: paymentIntent?.client_secret,
		});
	} catch (error) {
		// console.error("Error creating payment intent:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const savePaymentInfo = async (req, res) => {
	try {
		const { transaction_id, coins_purchased } = req?.body || {};
		const email = req?.decoded?.email;

		if (!transaction_id) {
			return res.status(400).send({ message: "transaction_id is required" });
		}

		let paymentIntent;
		try {
			paymentIntent = await stripe.paymentIntents.retrieve(transaction_id);
		} catch (error) {
			return res.status(400).send({ message: "Invalid transaction_id" });
		}

		if (paymentIntent?.status !== "succeeded") {
			return res.status(400).send({ message: "Payment has not succeeded" });
		}

		const meta = paymentIntent?.metadata || {};
		if (meta.buyer_email !== email) {
			return res
				.status(403)
				.send({ message: "Payment does not belong to this account" });
		}
		if (parseInt(meta.coins, 10) !== parseInt(coins_purchased, 10)) {
			return res.status(400).send({ message: "Coin amount mismatch" });
		}

		const { duplicate } = await creditCoinsForPayment({
			paymentIntentId: paymentIntent.id,
			buyerEmail: email,
			buyerName: meta.buyer_name || req?.body?.buyer_name || "",
			coins: meta.coins,
			amountPaid: (paymentIntent.amount || 0) / 100,
		});

		res.send({ message: "Payment recorded", duplicate });
	} catch (error) {
		// console.error("Error saving payment:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const stripeWebhook = async (req, res) => {
	const secret = process.env.STRIPE_WEBHOOK_SECRET;
	if (!secret) {
		return res.status(503).send({ message: "Webhook secret not configured" });
	}

	const sig = req.headers["stripe-signature"];
	let event;
	try {
		event = stripe.webhooks.constructEvent(req.body, sig, secret);
	} catch (error) {
		return res
			.status(400)
			.send({ message: `Webhook signature verification failed: ${error.message}` });
	}

	if (event.type !== "payment_intent.succeeded") {
		return res.send({ received: true });
	}

	const paymentIntent = event?.data?.object;
	const { buyer_email, buyer_name, coins } = paymentIntent?.metadata || {};
	if (!buyer_email || !coins) {
		return res.send({ received: true });
	}

	try {
		const { duplicate } = await creditCoinsForPayment({
			eventId: event.id,
			paymentIntentId: paymentIntent.id,
			buyerEmail: buyer_email,
			buyerName: buyer_name,
			coins,
			amountPaid: (paymentIntent.amount || 0) / 100,
		});
		res.send({ received: true, duplicate });
	} catch (error) {
		// console.error("Error processing webhook:", error);
		res.status(500).send({ message: "Failed to process webhook" });
	}
};

const getAllPayments = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const payments = await paymentsCollection
			.find({ buyer_email: email })
			.sort({ payment_date: -1 })
			.toArray();
		res.send(payments);
	} catch (error) {
		// console.error("Error fetching payments:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const paymentsController = {
	createPaymentIntent,
	savePaymentInfo,
	stripeWebhook,
	getAllPayments,
};

module.exports = paymentsController;
