const { ObjectId } = require("mongodb");
const sanitizeHtml = require("sanitize-html");
const { tasksCollection, usersCollection } = require("../../config/mongodb");

const RICH_TEXT_OPTIONS = {
	allowedTags: [
		"p",
		"br",
		"strong",
		"em",
		"b",
		"i",
		"ul",
		"ol",
		"li",
		"h2",
		"h3",
		"h4",
		"a",
		"code",
		"pre",
		"blockquote",
	],
	allowedAttributes: {
		a: ["href", "title", "target", "rel"],
	},
	transformTags: {
		a: (tagName, attribs) => {
			if (attribs.href) {
				attribs.href = attribs.href.replace(/^\s*javascript:/i, "#");
			}
			return {
				tagName,
				attribs: { ...attribs, target: "_blank", rel: "noopener noreferrer" },
			};
		},
	},
};

const sanitizeRichText = (value) =>
	typeof value === "string" ? sanitizeHtml(value, RICH_TEXT_OPTIONS) : value;

const toObjectId = (value) => {
	try {
		return new ObjectId(value);
	} catch {
		return null;
	}
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createTask = async (req, res) => {
	try {
		const newTask = req?.body || {};
		if (typeof newTask?.task_detail === "string") {
			newTask.task_detail = sanitizeRichText(newTask.task_detail);
		}
		if (typeof newTask?.submission_info === "string") {
			newTask.submission_info = sanitizeRichText(newTask.submission_info);
		}

		const requiredWorkers = Number(newTask?.required_workers) || 0;
		const payableAmount = Number(newTask?.payable_amount) || 0;
		const totalCost = requiredWorkers * payableAmount;
		if (requiredWorkers <= 0 || payableAmount <= 0) {
			return res.status(400).send({ message: "Invalid task budget" });
		}

		const buyerEmail = req?.decoded?.email || newTask?.posted_by;
		newTask.posted_by = buyerEmail;
		newTask.total_workers = requiredWorkers;
		newTask.createdAt = new Date().toISOString();
		newTask.updatedAt = new Date().toISOString();
		newTask.status = "active";

		const buyer = await usersCollection.findOne({ email: buyerEmail });
		if (!buyer) {
			return res.status(404).send({ message: "Buyer not found" });
		}
		if ((buyer?.microCoins || 0) < totalCost) {
			return res.status(400).send({ message: "Insufficient coins for this task" });
		}

		const deduction = await usersCollection.updateOne(
			{ email: buyerEmail, microCoins: { $gte: totalCost } },
			{ $inc: { microCoins: -totalCost } },
		);
		if (deduction.matchedCount === 0) {
			return res.status(400).send({ message: "Insufficient coins for this task" });
		}

		try {
			const result = await tasksCollection.insertOne(newTask);
			res.send(result);
		} catch (insertErr) {
			await usersCollection.updateOne(
				{ email: buyerEmail },
				{ $inc: { microCoins: totalCost } },
			);
			throw insertErr;
		}
	} catch (err) {
		// console.log("Error creating task:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAllTasks = async (req, res) => {
	try {
		const {
			search,
			category,
			sort,
			minPay,
			maxPay,
			exclude,
			page,
			limit,
		} = req?.query || {};
		const query = { required_workers: { $gt: 0 } };

		if (exclude) {
			const id = toObjectId(exclude);
			if (id) query._id = { $ne: id };
		}

		if (search && search.trim()) {
			const regex = new RegExp(escapeRegex(search.trim()), "i");
			query.$or = [{ task_title: regex }, { task_detail: regex }];
		}

		if (category) {
			query.category = category;
		}

		if (minPay || maxPay) {
			query.payable_amount = {};
			if (minPay) query.payable_amount.$gte = parseInt(minPay, 10);
			if (maxPay) query.payable_amount.$lte = parseInt(maxPay, 10);
		}

		let sortStage = { createdAt: -1 };
		switch (sort) {
			case "highest-pay":
				sortStage = { payable_amount: -1 };
				break;
			case "lowest-pay":
				sortStage = { payable_amount: 1 };
				break;
			case "deadline-soon":
				sortStage = { completion_deadline: 1 };
				break;
			case "deadline-far":
				sortStage = { completion_deadline: -1 };
				break;
			default:
				sortStage = { createdAt: -1 };
		}

		const pageNum = Math.max(1, parseInt(page, 10) || 1);
		const pageSize = Math.min(50, Math.max(1, parseInt(limit, 10) || 9));

		const [total, data, boardStats] = await Promise.all([
			tasksCollection.countDocuments(query),
			tasksCollection
				.find(query)
				.sort(sortStage)
				.skip((pageNum - 1) * pageSize)
				.limit(pageSize)
				.toArray(),
			tasksCollection
				.aggregate([
					{ $match: { required_workers: { $gt: 0 } } },
					{
						$group: {
							_id: null,
							totalSlots: { $sum: "$required_workers" },
							maxPay: { $max: "$payable_amount" },
						},
					},
				])
				.toArray(),
		]);

		res.send({
			data,
			total,
			page: pageNum,
			pageSize,
			aggregate: {
				totalSlots: boardStats[0]?.totalSlots || 0,
				maxPay: boardStats[0]?.maxPay || 0,
			},
		});
	} catch (err) {
		// console.error("Error fetching tasks:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getTaskCategories = async (req, res) => {
	try {
		const result = await tasksCollection
			.aggregate([
				{ $group: { _id: "$category" } },
				{ $match: { _id: { $nin: [null, ""] } } },
				{ $sort: { _id: 1 } },
			])
			.toArray();
		res.send({ data: result.map((item) => item._id) });
	} catch (err) {
		// console.error("Error fetching task categories:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getMyTasks = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const tasks = await tasksCollection
			.find({ posted_by: email })
			.sort({ completion_deadline: -1 })
			.toArray();
		res.send(tasks);
	} catch (err) {
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const deleteTask = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const query = { _id: new ObjectId(taskId) };
		const task = await tasksCollection.findOne(query);
		if (!task) {
			return res.status(404).send({ message: "Task not found!" });
		}
		if (task?.posted_by !== req?.decoded?.email) {
			return res.status(403).send({ message: "You can only delete your own tasks" });
		}
		if (task?.status === "active") {
			const refundAmount =
				(task?.required_workers || 0) * (task?.payable_amount || 0);
			await usersCollection.updateOne(
				{ email: task.posted_by },
				{ $inc: { microCoins: refundAmount } },
			);
		}
		const result = await tasksCollection.deleteOne(query);
		res.send(result);
	} catch (err) {
		console.error("Delete Task Error:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const updateTask = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const updates = req?.body || {};
		const filter = { _id: new ObjectId(taskId) };
		const task = await tasksCollection.findOne(filter);
		if (!task) {
			return res.status(404).send({ message: "Task not found!" });
		}
		const updateDoc = {
			$set: {
				task_title: updates?.task_title,
				task_detail: sanitizeRichText(updates?.task_detail),
				submission_info: sanitizeRichText(updates?.submission_info),
				updatedAt: new Date().toISOString(),
			},
		};

		const result = await tasksCollection.updateOne(filter, updateDoc);
		res.send(result);
	} catch (err) {
		// console.error("Update Task Error:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const updateWorkers = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const { status } = req?.body || {};

		const filter = { _id: new ObjectId(taskId) };
		const task = await tasksCollection.findOne(filter);

		if (!task) {
			return res.status(404).send({ message: "Task not found" });
		}

		let newCount = task?.required_workers || 0;

		if (status === "decrease") newCount--;
		else if (status === "increase") newCount++;

		// Prevent negative workers
		if (newCount < 0) newCount = 0;

		const updateDoc = {
			$set: {
				required_workers: newCount,
				status: newCount === 0 ? "completed" : "active",
			},
		};

		const result = await tasksCollection.updateOne(filter, updateDoc);
		res.send(result);
	} catch (err) {
		res
			.status(500)
			.send({ message: "Failed to update workers: " + err?.message });
	}
};

const getTasksForWorker = async (req, res) => {
	try {
		const tasks = await tasksCollection
			.find({ required_workers: { $gt: 0 } })
			.toArray();
		res.send(tasks);
	} catch (err) {
		// console.error("Error fetching tasks for worker:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getTaskById = async (req, res) => {
	try {
		const taskId = req?.params?.id;
		const id = toObjectId(taskId);
		if (!id) {
			return res.status(404).send({ message: "Task not found!" });
		}
		const query = { _id: id };
		const task = await tasksCollection.findOne(query);
		if (!task) {
			return res.status(404).send({ message: "Task not found!" });
		}
		res.send(task);
	} catch (err) {
		// console.error("Error fetching single task:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getAllTasksForAdmin = async (req, res) => {
	try {
		const tasks = await tasksCollection.find().toArray();
		res.send(tasks);
	} catch (err) {
		res.status(500).send({ message: "Failed to get tasks: " + err.message });
	}
};

const deleteTaskByAdmin = async (req, res) => {
	try {
		const id = req?.params?.id;
		const query = { _id: new ObjectId(id) };

		// Get the task
		const task = await tasksCollection.findOne(query);
		if (!task) return res.status(404).send({ message: "Task not found" });

		// If task is active, refund buyer
		if (task?.status === "active") {
			const buyer_email = task?.posted_by;
			const total_amount =
				(task?.required_workers || 0) * (task?.payable_amount || 0);

			// Fetch buyer
			const buyer = await usersCollection.findOne({ email: buyer_email });
			if (buyer) {
				const updatedCoins = (buyer?.microCoins || 0) + total_amount;
				await usersCollection.updateOne(
					{ email: buyer_email },
					{ $set: { microCoins: updatedCoins } },
				);
			}
		}

		// Delete the task
		const result = await tasksCollection.deleteOne(query);
		res.send(result);
	} catch (err) {
		res.status(500).send({ message: "Failed to delete task: " + err?.message });
	}
};

const tasksController = {
	createTask,
	getAllTasks,
	getTaskCategories,
	getMyTasks,
	deleteTask,
	updateTask,
	updateWorkers,
	getTasksForWorker,
	getTaskById,
	getAllTasksForAdmin,
	deleteTaskByAdmin,
};

module.exports = tasksController;
