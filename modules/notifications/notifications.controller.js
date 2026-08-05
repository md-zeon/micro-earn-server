const { ObjectId } = require("mongodb");
const { notificationsCollection } = require("../../config/mongodb");

const toObjectId = (value) => {
	try {
		return new ObjectId(value);
	} catch {
		return null;
	}
};

const getNotifications = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const { unread, page, limit } = req?.query || {};
		const query = { toEmail: email };

		if (unread === "true") {
			query.read = { $ne: true };
		}

		const pageNum = Math.max(1, parseInt(page, 10) || 1);
		const pageSize = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));

		const [data, total, unreadCount] = await Promise.all([
			notificationsCollection
				.find(query)
				.sort({ time: -1 })
				.skip((pageNum - 1) * pageSize)
				.limit(pageSize)
				.toArray(),
			notificationsCollection.countDocuments(query),
			notificationsCollection.countDocuments({
				toEmail: email,
				read: { $ne: true },
			}),
		]);

		res.send({ data, total, page: pageNum, pageSize, unreadCount });
	} catch (error) {
		res
			.status(500)
			.send({ message: "Failed to get notifications: " + error.message });
	}
};

const markNotificationRead = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const id = toObjectId(req?.params?.id);
		if (!id) {
			return res.status(404).send({ message: "Notification not found" });
		}
		const filter = { _id: id, toEmail: email };
		const result = await notificationsCollection.updateOne(filter, {
			$set: { read: true, readAt: new Date().toISOString() },
		});
		if (result.matchedCount === 0) {
			return res.status(404).send({ message: "Notification not found" });
		}
		res.send({ message: "Notification marked as read" });
	} catch (error) {
		res
			.status(500)
			.send({ message: "Failed to mark notification read: " + error.message });
	}
};

const markAllNotificationsRead = async (req, res) => {
	try {
		const email = req?.decoded?.email;
		const result = await notificationsCollection.updateMany(
			{ toEmail: email, read: { $ne: true } },
			{ $set: { read: true, readAt: new Date().toISOString() } },
		);
		res.send({ message: "All notifications marked as read", result });
	} catch (error) {
		res
			.status(500)
			.send({ message: "Failed to mark notifications read: " + error.message });
	}
};

const notificationsController = {
	getNotifications,
	markNotificationRead,
	markAllNotificationsRead,
};

module.exports = notificationsController;
