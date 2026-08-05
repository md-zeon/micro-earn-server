const { ObjectId } = require("mongodb");
const {
	submissionsCollection,
	usersCollection,
	paymentsCollection,
	tasksCollection,
	withdrawalsCollection,
} = require("../../config/mongodb");

const toObjectIdSafe = (value) => {
	try {
		return new ObjectId(value);
	} catch {
		return null;
	}
};

const monthKey = (date) => {
	const d = new Date(date);
	const month = d.toLocaleString("default", { month: "short" });
	return `${month} ${d.getFullYear()}`;
};

const fillMonthBuckets = (data, valueKey, months = 12) => {
	const byKey = new Map(data.map((item) => [item.name, item[valueKey] || 0]));
	const now = new Date();
	const buckets = [];
	for (let i = months - 1; i >= 0; i--) {
		const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
		const key = monthKey(d);
		buckets.push({ name: key, [valueKey]: byKey.get(key) || 0 });
	}
	return buckets;
};

const getWorkerEarningsStatistics = async (req, res) => {
	try {
		const worker_email = req.decoded?.email;

		// Get approved submissions for earnings data
		const approvedSubmissions = await submissionsCollection
			.find({ worker_email: worker_email, status: "approved" })
			.toArray();

		// Group earnings by month
		const earningsByMonth = {};
		approvedSubmissions.forEach((submission) => {
			const date = new Date(submission.updatedAt);
			const month = date.toLocaleString("default", { month: "short" });
			const year = date.getFullYear();
			const key = `${month} ${year}`;

			if (!earningsByMonth[key]) {
				earningsByMonth[key] = 0;
			}
			earningsByMonth[key] += submission.payable_amount || 0;
		});

		// Convert to array format for chart
		const earningsData = Object.entries(earningsByMonth).map(
			([name, earnings]) => ({
				name,
				earnings,
			}),
		);

		res.send(fillMonthBuckets(earningsData, "earnings"));
	} catch (error) {
		console.error("Failed to fetch worker earnings stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getWorkerSubmissionStatistics = async (req, res) => {
	try {
		const worker_email = req.decoded?.email;

		// Get all submissions for the worker
		const submissions = await submissionsCollection
			.find({ worker_email: worker_email })
			.toArray();

		// Count submissions by status
		const statusCounts = {
			approved: 0,
			pending: 0,
			rejected: 0,
		};

		submissions.forEach((submission) => {
			if (statusCounts.hasOwnProperty(submission.status)) {
				statusCounts[submission.status]++;
			}
		});

		// Convert to array format for chart
		const submissionStats = Object.entries(statusCounts).map(
			([name, value]) => ({
				name: name.charAt(0).toUpperCase() + name.slice(1),
				value,
			}),
		);

		res.send(submissionStats);
	} catch (error) {
		console.error("Failed to fetch worker submission stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getBuyerTaskStatistics = async (req, res) => {
	try {
		const buyer_email = req.decoded?.email;

		// Get all tasks for the buyer
		const tasks = await tasksCollection
			.find({ posted_by: buyer_email })
			.toArray();

		// Count tasks by status
		const statusCounts = {
			active: 0,
			completed: 0,
		};

		tasks.forEach((task) => {
			if (statusCounts.hasOwnProperty(task.status)) {
				statusCounts[task.status]++;
			}
		});

		// Convert to array format for chart
		const taskStats = Object.entries(statusCounts).map(([name, value]) => ({
			name: name.charAt(0).toUpperCase() + name.slice(1),
			value,
		}));

		res.send(taskStats);
	} catch (error) {
		console.error("Failed to fetch buyer task stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getBuyerPaymentStatistics = async (req, res) => {
	try {
		const buyer_email = req.decoded?.email;

		// Get all payments for the buyer
		const payments = await paymentsCollection
			.find({ buyer_email: buyer_email })
			.toArray();

		// Group payments by month
		const paymentsByMonth = {};
		payments.forEach((payment) => {
			const date = new Date(payment.createdAt);
			const month = date.toLocaleString("default", { month: "short" });
			const year = date.getFullYear();
			const key = `${month} ${year}`;

			if (!paymentsByMonth[key]) {
				paymentsByMonth[key] = 0;
			}
			paymentsByMonth[key] += payment.amount_paid || 0;
		});

		// Convert to array format for chart
		const paymentData = Object.entries(paymentsByMonth).map(
			([name, payments]) => ({
				name,
				payments,
			}),
		);

		res.send(fillMonthBuckets(paymentData, "payments"));
	} catch (error) {
		console.error("Failed to fetch buyer payment stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminTaskStatistics = async (req, res) => {
	try {
		// Get all tasks
		const tasks = await tasksCollection.find().toArray();

		// Group tasks by creation month
		const tasksByMonth = {};
		tasks.forEach((task) => {
			const date = new Date(task.createdAt);
			const month = date.toLocaleString("default", { month: "short" });
			const year = date.getFullYear();
			const key = `${month} ${year}`;

			if (!tasksByMonth[key]) {
				tasksByMonth[key] = 0;
			}
			tasksByMonth[key]++;
		});

		// Convert to array format for chart
		const taskData = Object.entries(tasksByMonth).map(([name, tasks]) => ({
			name,
			tasks,
		}));

		res.send(fillMonthBuckets(taskData, "tasks"));
	} catch (error) {
		console.error("Failed to fetch admin task stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminUserStatistics = async (req, res) => {
	try {
		// Get user counts by role
		const workers = await usersCollection.countDocuments({
			role: "worker",
		});
		const buyers = await usersCollection.countDocuments({
			role: "buyer",
		});

		// Convert to array format for chart
		const userData = [
			{ name: "Workers", value: workers },
			{ name: "Buyers", value: buyers },
		];

		res.send(userData);
	} catch (error) {
		console.error("Failed to fetch admin user stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminRevenueStatistics = async (req, res) => {
	try {
		const payments = await paymentsCollection.find().toArray();
		const byMonth = {};
		payments.forEach((payment) => {
			const key = monthKey(payment.createdAt || payment.payment_date);
			if (!byMonth[key]) byMonth[key] = 0;
			byMonth[key] += Number(payment.amount_paid) || 0;
		});
		const data = Object.entries(byMonth).map(([name, revenue]) => ({
			name,
			revenue,
		}));
		res.send(fillMonthBuckets(data, "revenue"));
	} catch (error) {
		console.error("Failed to fetch admin revenue stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminWithdrawalStatistics = async (req, res) => {
	try {
		const withdrawals = await withdrawalsCollection
			.find({ status: "approved" })
			.toArray();
		const byMonth = {};
		withdrawals.forEach((withdrawal) => {
			const key = monthKey(withdrawal.updatedAt || withdrawal.withdraw_date);
			if (!byMonth[key]) byMonth[key] = 0;
			byMonth[key] += Number(withdrawal.withdrawal_amount) || 0;
		});
		const data = Object.entries(byMonth).map(([name, payout]) => ({
			name,
			payout,
		}));
		res.send(fillMonthBuckets(data, "payout"));
	} catch (error) {
		console.error("Failed to fetch admin withdrawal stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminTopTasks = async (req, res) => {
	try {
		const grouped = await submissionsCollection
			.aggregate([
				{ $group: { _id: "$task_id", submissions: { $sum: 1 } } },
				{ $sort: { submissions: -1 } },
				{ $limit: 5 },
			])
			.toArray();

		const ids = grouped.map((g) => toObjectIdSafe(g._id)).filter(Boolean);
		const tasks = ids.length
			? await tasksCollection.find({ _id: { $in: ids } }).toArray()
			: [];
		const taskMap = new Map(tasks.map((t) => [String(t._id), t]));

		const data = grouped.map((g) => {
			const task = taskMap.get(String(g._id));
			return {
				_id: g._id,
				task_title: task?.task_title ?? "Unknown task",
				payable_amount: task?.payable_amount ?? 0,
				submissions: g.submissions,
			};
		});

		res.send({ data });
	} catch (error) {
		console.error("Failed to fetch admin top tasks:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAdminTotalStatistics = async (req, res) => {
	const workers = await usersCollection.countDocuments({
		role: "worker",
	});
	const buyers = await usersCollection.countDocuments({ role: "buyer" });
	const allUsers = await usersCollection.find().toArray();
	const totalCoins =
		allUsers?.reduce((sum, u) => sum + (u?.microCoins || 0), 0) || 0;
	const payments = await paymentsCollection.find().toArray();
	const totalPayments =
		payments?.reduce((sum, p) => sum + (p?.amount_paid || 0), 0) || 0;

	res.send({
		totalWorkers: workers,
		totalBuyers: buyers,
		totalCoins,
		totalPayments,
	});
};

const getTotalStatistics = async (req, res) => {
	try {
		// get total workers, buyers, tasks completed, total coins
		const totalWorkers = await usersCollection.countDocuments({
			role: "worker",
		});
		const totalBuyers = await usersCollection.countDocuments({
			role: "buyer",
		});
		const totalTasks = await tasksCollection.countDocuments({
			status: "completed",
		});
		const totalCoins = await usersCollection
			.aggregate([
				{ $match: { role: "worker" } },
				{ $group: { _id: null, total: { $sum: "$microCoins" } } },
			])
			.toArray();

		res.send({
			totalWorkers,
			totalBuyers,
			totalTasks,
			totalCoins: totalCoins[0]?.total || 0,
		});
	} catch (error) {
		console.error("Failed to fetch total stats:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const statisticsController = {
	getWorkerEarningsStatistics,
	getWorkerSubmissionStatistics,
	getBuyerTaskStatistics,
	getBuyerPaymentStatistics,
	getAdminTaskStatistics,
	getAdminUserStatistics,
	getAdminRevenueStatistics,
	getAdminWithdrawalStatistics,
	getAdminTopTasks,
	getAdminTotalStatistics,
	getTotalStatistics,
};
module.exports = statisticsController;
