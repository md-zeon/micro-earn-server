const { ObjectId } = require("mongodb");
const admin = require("../../config/firebase");
const {
	usersCollection,
	tasksCollection,
	withdrawalsCollection,
	notificationsCollection,
} = require("../../config/mongodb");

const getAllUsers = async (req, res) => {
	try {
		const users = await usersCollection.find().sort({ createdAt: -1 }).toArray();
		res.send(users);
	} catch (err) {
		res.status(500).send({ message: "Failed to get users: " + err.message });
	}
};

const getAllTasks = async (req, res) => {
	try {
		const tasks = await tasksCollection.find().sort({ createdAt: -1 }).toArray();
		res.send(tasks);
	} catch (err) {
		res.status(500).send({ message: "Failed to get tasks: " + err.message });
	}
};

const getWithdrawRequests = async (req, res) => {
	try {
		const pendingRequests = await withdrawalsCollection
			.find({ status: "pending" })
			.sort({ withdraw_date: -1 })
			.toArray();
		const approvedRequests = await withdrawalsCollection
			.find({ status: "approved" })
			.sort({ withdraw_date: -1 })
			.toArray();
		res.send({ pendingRequests, approvedRequests });
	} catch (err) {
		res.status(500).send({ message: "Failed to load withdraw requests" });
	}
};

const approveWithdrawRequest = async (req, res) => {
	try {
		const withdrawId = req?.params?.id;
		const filter = { _id: new ObjectId(withdrawId) };

		const withdrawal = await withdrawalsCollection.findOne(filter);
		if (!withdrawal) {
			return res.status(404).send({ message: "Withdrawal request not found" });
		}
		if (withdrawal.status === "approved") {
			return res.status(400).send({ message: "Request already approved" });
		}

		// Decrement worker's coins atomically, only if balance covers it
		const coins = Number(withdrawal.withdrawal_coin) || 0;
		if (coins <= 0) {
			return res.status(400).send({ message: "Invalid withdrawal amount" });
		}
		const coinUpdate = await usersCollection.updateOne(
			{ email: withdrawal.worker_email, microCoins: { $gte: coins } },
			{ $inc: { microCoins: -coins } },
		);
		if (coinUpdate.matchedCount === 0) {
			return res
				.status(400)
				.send({ message: "Insufficient worker balance for this withdrawal" });
		}

		// Mark the request as approved
		await withdrawalsCollection.updateOne(filter, {
			$set: { status: "approved", updatedAt: new Date().toISOString() },
		});

		// Notify the worker
		await notificationsCollection.insertOne({
			message: `Your withdrawal of ${withdrawal.withdrawal_amount || coins} has been approved.`,
			toEmail: withdrawal.worker_email,
			actionRoute: "/dashboard/withdrawals",
			time: new Date(),
		});

		res.send({ message: "Withdrawal approved successfully" });
	} catch (err) {
		res.status(500).send({
			message: "Failed to approve withdraw request: " + err?.message,
		});
	}
};

const approveTask = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const filter = { _id: new ObjectId(taskId) };
		const task = await tasksCollection.findOne(filter);
		if (!task) {
			return res.status(404).send({ message: "Task not found" });
		}

		await tasksCollection.updateOne(filter, {
			$set: { status: "active", updatedAt: new Date().toISOString() },
		});

		await notificationsCollection.insertOne({
			message: `Your task "${task.task_title}" has been approved and is now live.`,
			toEmail: task.posted_by,
			actionRoute: "/dashboard/my-tasks",
			time: new Date(),
		});

		res.send({ message: "Task approved successfully" });
	} catch (err) {
		res.status(500).send({ message: "Failed to approve task: " + err?.message });
	}
};

const rejectTask = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const filter = { _id: new ObjectId(taskId) };
		const task = await tasksCollection.findOne(filter);
		if (!task) {
			return res.status(404).send({ message: "Task not found" });
		}

		await tasksCollection.updateOne(filter, {
			$set: { status: "rejected", updatedAt: new Date().toISOString() },
		});

		await notificationsCollection.insertOne({
			message: `Your task "${task.task_title}" was rejected. Please review and fix it.`,
			toEmail: task.posted_by,
			actionRoute: "/dashboard/my-tasks",
			time: new Date(),
		});

		res.send({ message: "Task rejected successfully" });
	} catch (err) {
		res.status(500).send({ message: "Failed to reject task: " + err?.message });
	}
};

const deleteTask = async (req, res) => {
	try {
		const id = req?.params?.id;
		const query = { _id: new ObjectId(id) };

		const task = await tasksCollection.findOne(query);
		if (!task) {
			return res.status(404).send({ message: "Task not found" });
		}

		// Refund the buyer if the task is still active
		if (task?.status === "active") {
			const totalAmount = (task?.required_workers || 0) * (task?.payable_amount || 0);
			await usersCollection.updateOne(
				{ email: task.posted_by },
				{ $inc: { microCoins: totalAmount } },
			);
		}

		await tasksCollection.deleteOne(query);
		res.send({ message: "Task deleted successfully" });
	} catch (err) {
		res.status(500).send({ message: "Failed to delete task: " + err?.message });
	}
};

const updateUserRole = async (req, res) => {
	try {
		const userId = req?.params?.id;
		const { role } = req?.body || {};
		const validRoles = ["admin", "buyer", "worker"];
		if (!validRoles.includes(role)) {
			return res.status(400).send({ message: "Invalid role provided" });
		}

		const filter = { _id: new ObjectId(userId) };
		const user = await usersCollection.findOne(filter);
		if (!user) {
			return res.status(404).send({ message: "User not found" });
		}

		await usersCollection.updateOne(filter, {
			$set: { role, updatedAt: new Date().toISOString() },
		});
		res.send({ message: "Role updated successfully" });
	} catch (err) {
		res.status(500).send({ message: "Failed to update user role: " + err?.message });
	}
};

const deleteUser = async (req, res) => {
	try {
		const userId = req?.params?.id;
		const filter = { _id: new ObjectId(userId) };

		const user = await usersCollection.findOne(filter);
		if (!user) {
			return res.status(404).send({ message: "User not found" });
		}

		if (user?.uid) {
			try {
				await admin.auth().deleteUser(user.uid);
			} catch (firebaseErr) {
				console.error("Firebase delete failed (continuing):", firebaseErr.message);
			}
		}

		await usersCollection.deleteOne(filter);
		res.send({ message: "User deleted successfully" });
	} catch (err) {
		res.status(500).send({ message: "Failed to delete user: " + err?.message });
	}
};

const adminController = {
	getAllUsers,
	getAllTasks,
	getWithdrawRequests,
	approveWithdrawRequest,
	approveTask,
	rejectTask,
	deleteTask,
	updateUserRole,
	deleteUser,
};

module.exports = adminController;
