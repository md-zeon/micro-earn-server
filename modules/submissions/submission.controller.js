const { ObjectId } = require("mongodb");
const {
	submissionsCollection,
	notificationsCollection,
	tasksCollection,
	usersCollection,
} = require("../../config/mongodb");

const toObjectId = (value) => {
	try {
		return new ObjectId(value);
	} catch {
		return null;
	}
};

const submitTask = async (req, res) => {
	try {
		const newSubmission = req?.body || {};
		newSubmission.updatedAt = new Date().toISOString();
		newSubmission.status = "pending";

		const worker = await usersCollection.findOne({
			email: newSubmission?.worker_email,
		});
		newSubmission.worker_name =
			newSubmission?.worker_name ||
			worker?.name ||
			worker?.displayName ||
			"";
		newSubmission.worker_photo = worker?.photoURL || worker?.photo || "";

		// Insert the submission
		const result = await submissionsCollection.insertOne(newSubmission);

		// Decrement the worker slot server-side (single source of truth)
		const taskId = toObjectId(newSubmission?.task_id);
		if (taskId) {
			const task = await tasksCollection.findOne({ _id: taskId });
			if (task && (task?.required_workers || 0) > 0) {
				const newCount = (task?.required_workers || 0) - 1;
				await tasksCollection.updateOne(
					{ _id: taskId },
					{
						$set: {
							required_workers: newCount,
							status: newCount === 0 ? "completed" : "active",
							updatedAt: new Date().toISOString(),
						},
					},
				);
			}
		}

		// Notify buyer
		await notificationsCollection.insertOne({
			message: `You have a new submission for "${newSubmission?.task_title}".`,
			toEmail: newSubmission?.buyer_email,
			actionRoute: "/dashboard",
			time: new Date(),
		});

		res.send(result);
	} catch (err) {
		// console.error("Error saving submission:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getSubmissions = async (req, res) => {
	try {
		const worker_email = req.decoded?.email;
		const query = { worker_email };
		const result = await submissionsCollection.find(query).toArray();
		res.send(result);
	} catch (err) {
		// console.error("Error fetching submissions:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const updateSubmissionStatus = async (req, res) => {
	try {
		const { submissionId, status } = req?.body || {};
		if (!["approved", "rejected"].includes(status)) {
			return res.status(400).send({ message: "Invalid status" });
		}

		const id = toObjectId(submissionId);
		if (!id) {
			return res.status(404).send({ message: "Submission not found!" });
		}

		const filter = { _id: id };
		const submission = await submissionsCollection.findOne(filter);
		if (!submission) {
			return res.status(404).send({ message: "Submission not found!" });
		}

		// Idempotency: a repeated request must never double-credit
		if (submission.status === status) {
			return res.send({ result: { acknowledged: true }, duplicate: true });
		}
		if (submission.status === "approved") {
			return res.status(400).send({ message: "Submission already approved" });
		}

		const task = await tasksCollection.findOne({
			_id: toObjectId(submission?.task_id),
		});

		if (status === "approved") {
			// Credit the worker exactly once, server-side
			const payable = Number(task?.payable_amount) || 0;
			await usersCollection.updateOne(
				{ email: submission?.worker_email },
				{ $inc: { microCoins: payable } },
			);
		} else {
			// Re-open the worker slot
			const taskId = toObjectId(submission?.task_id);
			if (taskId) {
				await tasksCollection.updateOne(
					{ _id: taskId },
					{ $inc: { required_workers: 1 } },
				);
				await tasksCollection.updateOne(
					{ _id: taskId },
					{
						$set: {
							status: "active",
							updatedAt: new Date().toISOString(),
						},
					},
				);
			}
		}

		await submissionsCollection.updateOne(filter, {
			$set: {
				status,
				updatedAt: new Date().toISOString(),
			},
		});

		if (task && submission?.worker_email) {
			let message = "";
			if (status === "approved") {
				message = `You have earned ${task?.payable_amount} coins from ${submission?.buyer_name} for completing "${task?.task_title}".`;
			} else if (status === "rejected") {
				message = `Your submission for "${task?.task_title}" was rejected by ${submission?.buyer_name}.`;
			}

			await notificationsCollection.insertOne({
				message,
				toEmail: submission?.worker_email,
				actionRoute: "/dashboard",
				time: new Date(),
			});
		}

		res.send({ message: `Submission ${status}` });
	} catch (err) {
		// console.error("Submission status update error:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const getBuyerSubmissions = async (req, res) => {
	try {
		const email = req.decoded?.email;
		const result = await submissionsCollection
			.find({ buyer_email: email })
			.toArray();
		res.send(result);
	} catch (err) {
		// console.error("Error fetching buyer submissions:", err);
		res.status(500).send({ message: "Internal Server Error" });
	}
};

const submissionController = {
	submitTask,
	getSubmissions,
	updateSubmissionStatus,
	getBuyerSubmissions,
};
module.exports = submissionController;
