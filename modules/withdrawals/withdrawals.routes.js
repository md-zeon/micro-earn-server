const express = require("express");
const verifyFirebaseToken = require("../../middlewares/verifyFirebaseToken");
const verifyWorker = require("../../middlewares/verifyWorker");
const withdrawalsController = require("./withdrawals.controller");
const router = express.Router();

// Create New WithDrawal
router.post(
	"/",
	verifyFirebaseToken,
	verifyWorker,
	withdrawalsController.createWithdrawal,
);

// Get Withdrawals
router.get(
	"/",
	verifyFirebaseToken,
	verifyWorker,
	withdrawalsController.getWithdrawals,
);

const withdrawalsRoutes = router;
module.exports = withdrawalsRoutes;
