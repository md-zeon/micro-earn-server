const { ObjectId } = require("mongodb");
const admin = require("../../config/firebase");
const {
	usersCollection,
	tasksCollection,
	submissionsCollection,
} = require("../../config/mongodb");

const toObjectId = (value) => {
	try {
		return new ObjectId(value);
	} catch {
		return null;
	}
};

const createUser = async (req, res) => {
	const userData = req.body;
	userData.role = userData?.role || "worker";
	userData.createdAt = new Date().toISOString();
	userData.lastLoggedInAt = new Date().toISOString();
	try {
		const query = { email: userData?.email };
		const userExists = await usersCollection.findOne(query);
		// console.log("Does User Exist? ", !!userExists ? "Yes" : "No");
		if (!!userExists) {
			const result = await usersCollection.updateOne(query, {
				$set: {
					lastLoggedInAt: new Date().toISOString(),
				},
			});
			// console.log("updated User Last Login Time");
			return res.send(result);
		}

		userData.microCoins = userData?.role === "worker" ? 10 : 50;
		// console.log("Creating New User...");
		const result = await usersCollection.insertOne(userData);
		// console.log("User Created Successfully!");
		res.send(result);
	} catch (error) {
		console.error("Error in createUser:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getUserRole = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const query = { email: email };
		const user = await usersCollection.findOne(query);
		if (!user) {
			return res.status(404).send({ message: "User Not Found" });
		}
		res.send({ role: user?.role });
	} catch (error) {
		console.error("Error getting user role:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAvailableCoins = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const query = { email: email };
		const user = await usersCollection.findOne(query);
		if (!user) {
			return res.status(404).send({ message: "User Not Found" });
		}
		res.send({ microCoins: user?.microCoins });
	} catch (error) {
		console.error("Error getting available coins:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getWorkerStats = async (email) => {
	const submissions = await submissionsCollection
		.find({ worker_email: email })
		.toArray();
	const approved = submissions.filter((s) => s?.status === "approved");
	const pending = submissions.filter((s) => s?.status === "pending");

	const taskIds = approved.map((s) => toObjectId(s?.task_id)).filter(Boolean);

	let totalEarned = 0;
	if (taskIds.length > 0) {
		const tasks = await tasksCollection
			.find({ _id: { $in: taskIds } })
			.toArray();
		const amountByTask = new Map(
			tasks.map((t) => [String(t?._id), Number(t?.payable_amount) || 0]),
		);
		totalEarned = approved.reduce(
			(sum, s) => sum + (amountByTask.get(String(s?.task_id)) || 0),
			0,
		);
	}

	return {
		completedTasks: approved.length,
		pendingSubmissions: pending.length,
		totalEarned,
	};
};

const getProfile = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const user = await usersCollection.findOne({ email });
		if (!user) {
			return res.status(404).send({ message: "User Not Found" });
		}

		const stats = {};
		const { role } = user;

		if (role === "worker") {
			Object.assign(stats, await getWorkerStats(email));
		} else if (role === "buyer") {
			const [tasks, submissions] = await Promise.all([
				tasksCollection.find({ posted_by: email }).toArray(),
				submissionsCollection.find({ buyer_email: email }).toArray(),
			]);

			stats.postedTasks = tasks.length;
			stats.activeTasks = tasks.filter((t) => t?.status === "active").length;
			stats.totalSpent = tasks.reduce(
				(sum, t) =>
					sum + (Number(t?.payable_amount) || 0) * (Number(t?.total_workers) || 0),
				0,
			);
			stats.receivedSubmissions = submissions.length;
		}

		res.send({ user, stats });
	} catch (error) {
		console.error("Error getting profile:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const updateMicroCoins = async (req, res) => {
	try {
		const email = req?.params?.email;
		const { coinsToUpdate, status } = req?.body || {};
		const filter = { email: email };
		const updateDoc = {
			$inc: {
				microCoins: status === "decrease" ? -coinsToUpdate : coinsToUpdate,
			},
		};
		const result = await usersCollection.updateOne(filter, updateDoc);
		res.send(result);
	} catch (error) {
		console.error("Error updating micro coins:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAllUsers = async (req, res) => {
	try {
		const users = await usersCollection.find().toArray();
		res.send(users);
	} catch (err) {
		res.status(500).send({ message: "Failed to get users: " + err.message });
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
		// delete user from firebase
		if (user?.uid) {
			try {
				await admin.auth().deleteUser(user?.uid);
			} catch (firebaseErr) {
				console.error(
					"Firebase delete failed (continuing):",
					firebaseErr?.message,
				);
			}
		}

		// Delete from mongoDB
		const result = await usersCollection.deleteOne(filter);

		res.send({ message: "User deleted successfully", result });
	} catch (err) {
		res.status(500).send({ message: "Failed to delete user: " + err?.message });
	}
};

const updateUserRole = async (req, res) => {
	try {
		const userId = req?.params?.id;
		const { role } = req?.body || {};
		const filter = { _id: new ObjectId(userId) };
		const updateDoc = {
			$set: { role: role, updatedAt: new Date().toISOString() },
		};
		const result = await usersCollection.updateOne(filter, updateDoc);
		res.send(result);
	} catch (err) {
		res
			.status(500)
			.send({ message: "Failed to update user role: " + err?.message });
	}
};

const getTopWorkers = async (req, res) => {
	try {
		const topWorkers = await usersCollection
			.find({ role: "worker" })
			.sort({ microCoins: -1 })
			.limit(6)
			.project({ name: 1, photoURL: 1, microCoins: 1 })
			.toArray();

		res.send(topWorkers);
	} catch (error) {
		console.error("Error getting top workers:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getPublicProfile = async (req, res) => {
	try {
		const id = req?.params?.id;
		const objectId = toObjectId(id);
		if (!objectId) {
			return res.status(400).send({ message: "Invalid user id" });
		}

		const user = await usersCollection.findOne({ _id: objectId });
		if (!user || user?.role !== "worker") {
			return res.status(404).send({ message: "User Not Found" });
		}

		const stats = await getWorkerStats(user?.email);

		res.send({
			user: {
				_id: user?._id,
				name: user?.name,
				photoURL: user?.photoURL,
				email: user?.email,
				role: user?.role,
				microCoins: user?.microCoins,
				createdAt: user?.createdAt,
			},
			stats,
		});
	} catch (error) {
		console.error("Error getting public profile:", error);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const updateUserProfile = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const { name, photoURL } = req?.body || {};
		const query = { email };
		const result = await usersCollection.updateOne(query, {
			$set: {
				name,
				photoURL,
				updatedAt: new Date().toISOString(),
			},
		});
		res.send(result);
	} catch (error) {
		res
			.status(500)
			.send({ message: "Failed to update profile: " + error?.message });
	}
};

const userController = {
	createUser,
	getUserRole,
	getAvailableCoins,
	getProfile,
	updateMicroCoins,
	getAllUsers,
	deleteUser,
	updateUserRole,
	getTopWorkers,
	getPublicProfile,
	updateUserProfile,
};

module.exports = userController;
