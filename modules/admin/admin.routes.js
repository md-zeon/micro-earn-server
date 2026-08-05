const express = require("express");
const verifyFirebaseToken = require("../../middlewares/verifyFirebaseToken");
const verifyAdmin = require("../../middlewares/verifyAdmin");
const adminController = require("./admin.controller");
const router = express.Router();

// All routes in this module require a valid Firebase token + admin role
router.use(verifyFirebaseToken, verifyAdmin);

// Users
router.get("/users", adminController.getAllUsers);
router.patch("/update-role/:id", adminController.updateUserRole);
router.delete("/delete-user/:id", adminController.deleteUser);

// Tasks
router.get("/tasks", adminController.getAllTasks);
router.patch("/approve-task/:id", adminController.approveTask);
router.patch("/reject-task/:id", adminController.rejectTask);
router.delete("/delete-task/:id", adminController.deleteTask);

// Withdrawals
router.get("/withdraw-requests", adminController.getWithdrawRequests);
router.patch("/approve-withdraw/:id", adminController.approveWithdrawRequest);

const adminRoutes = router;
module.exports = adminRoutes;
