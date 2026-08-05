const {
	withdrawalsCollection,
	usersCollection,
	notificationsCollection,
} = require("../../config/mongodb");

const createWithdrawal = async (req, res) => {
	try {
		const newWithdrawal = req?.body || {};
		// console.log("New Withdrawal Payload:", newWithdrawal);
		newWithdrawal.status = "pending";
		// Insert the withdrawal
		const result = await withdrawalsCollection.insertOne(newWithdrawal);

		// Notify Admin
		const admin = await usersCollection.findOne({ role: "admin" });
		await notificationsCollection.insertOne({
			message: `You have a new withdrawal request of ${newWithdrawal?.withdrawal_amount}$ from ${newWithdrawal?.worker_name}.`,
			toEmail: admin?.email,
			actionRoute: "/dashboard",
			time: new Date(),
		});
		res.send(result);
	} catch (err) {
		// console.error("Error saving withdrawal:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getWithdrawals = async (req, res) => {
	try {
		const worker_email = req.decoded?.email;
		const query = { worker_email };
		const result = await withdrawalsCollection
			.find(query)
			.sort({ withdraw_date: -1 })
			.toArray();
		res.send(result);
	} catch (err) {
		// console.error("Error fetching withdrawals:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const withdrawalsController = {
	createWithdrawal,
	getWithdrawals,
};

module.exports = withdrawalsController;
