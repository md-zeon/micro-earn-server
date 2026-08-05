const express = require("express");
const verifyFirebaseToken = require("../../middlewares/verifyFirebaseToken");
const notificationsController = require("./notifications.controller");
const router = express.Router();

// Get Notifications based on user email
router.get("/", verifyFirebaseToken, notificationsController.getNotifications);

// Mark a single notification as read
router.patch(
	"/:id/read",
	verifyFirebaseToken,
	notificationsController.markNotificationRead,
);

// Mark all notifications as read
router.patch(
	"/read-all",
	verifyFirebaseToken,
	notificationsController.markAllNotificationsRead,
);

const notificationsRoutes = router;
module.exports = notificationsRoutes;
