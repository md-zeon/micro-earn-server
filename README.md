# MicroEarn - Server Side

![Express](https://img.shields.io/badge/Express-5-green)
![Node](https://img.shields.io/badge/Node.js-22-blue)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28)
![Stripe](https://img.shields.io/badge/Stripe-635BFF)

## Live API

🔗 **Live API URL:** [https://micro-earn-server.vercel.app/](https://micro-earn-server.vercel.app/)

## Overview

MicroEarn is a micro-task marketplace where buyers post tasks and workers complete them for coin-based payments. This server handles **authentication, task management, submissions, payments (Stripe), withdrawals, notifications, and admin operations** for the MicroEarn platform.

The server is built with **Express 5 (CommonJS)** and the raw **MongoDB Node driver** (no ODM), using **Firebase** for authentication and **Stripe** for payments.

## Tech Stack

- **Express 5** – Web framework
- **MongoDB** – Database (native `mongodb` driver, DB name: `microEarnDB`)
- **Firebase Admin** – Authentication (ID token verification)
- **Stripe** – Payment processing
- **sanitize-html** – Rich text sanitization
- **Vercel** – Hosting / deployment

## Features

- 🔐 **User Authentication** – Firebase ID token verification (`verifyFirebaseToken`) with role-based guards (`verifyAdmin`, `verifyBuyer`, `verifyWorker`).
- 📝 **Task Management** – Create, update, delete, and search tasks. Creating a task deducts the required coins from the buyer's balance **server-side**; deleting an active task refunds unfilled slot costs.
- 💵 **Stripe Payments** – Payment intents, payment confirmation, and an idempotent webhook that credits purchased coins (per `event_id`).
- 🧾 **Submission System** – Workers submit tasks; buyers approve/reject; approved submissions credit the worker's balance.
- 🏦 **Withdrawals** – Workers request withdrawals (rate: 20 coins = $1, minimum 200 coins); admins approve/reject. Approval uses a guarded atomic balance update that can never drive a balance negative.
- 📊 **Statistics** – Worker, buyer, and admin analytics endpoints.
- 🔔 **Notifications** – Per-user notifications with read/unread tracking.
- 🛡️ **Role-Based Access** – Buyer, Worker, and Admin role guards on every route.
- 🧹 **Sanitization** – Rich text details are sanitized with `sanitize-html`.

## API Endpoints

### Base Route

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| GET | `/` | Public | Health check (returns "MicroEarn Server is running...") |

### Users

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| POST | `/user` | Public | Create a user |
| GET | `/user` | Admin | Get all users |
| GET | `/user/role` | Authenticated | Get the current user's role |
| GET | `/user/available-coins` | Authenticated | Get the current user's coin balance |
| GET | `/user/me` | Authenticated | Get the current user's profile |
| GET | `/user/top-workers` | Public | Get top workers |
| GET | `/user/:id/public` | Public | Get a user's public profile |
| PATCH | `/user/update-profile` | Authenticated | Update the current user's profile |
| PATCH | `/user/update-role/:id` | Admin | Update a user's role |
| DELETE | `/user/:id` | Admin | Delete a user |

### Tasks

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| GET | `/tasks` | Public | List tasks (search, category, sort, pagination) |
| GET | `/tasks/admin` | Admin | Get all tasks for the admin panel |
| GET | `/tasks/my-tasks` | Buyer | Get tasks posted by the current buyer |
| GET | `/tasks/task-categories` | Public | Get task categories |
| GET | `/tasks/tasks-for-worker` | Worker | Get available tasks for workers |
| POST | `/tasks` | Buyer | Create a task (**charges coins server-side**) |
| PATCH | `/tasks/update-workers/:id` | Authenticated | Update worker assignments |
| GET | `/tasks/:id` | Public | Get a single task |
| PATCH | `/tasks/:id` | Buyer | Update a task |
| DELETE | `/tasks/:id` | Buyer | Delete a task (**refunds if active**) |
| DELETE | `/tasks/admin/:id` | Admin | Delete a task (admin) |

### Payments

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| POST | `/payments/create-payment-intent` | Authenticated | Create a Stripe payment intent |
| POST | `/payments` | Buyer | Record a payment |
| GET | `/payments` | Buyer | Get the buyer's payment history |
| POST | `/payments/webhook` | Stripe | Stripe webhook (raw body, idempotent coin credit) |

### Submissions

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| POST | `/submissions` | Worker | Submit a task |
| GET | `/submissions` | Worker | Get the worker's submissions |
| PATCH | `/submissions/status-update` | Buyer | Approve / reject a submission |
| GET | `/submissions/buyer` | Buyer | Get submissions on the buyer's tasks |

### Withdrawals

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| POST | `/withdrawals` | Worker | Request a withdrawal |
| GET | `/withdrawals` | Worker | Get the worker's withdrawal history |

### Statistics

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| GET | `/statistics` | Public | Global platform statistics |
| GET | `/statistics/worker/earnings-stats` | Worker | Worker earnings stats |
| GET | `/statistics/worker/submission-stats` | Worker | Worker submission stats |
| GET | `/statistics/buyer/task-stats` | Buyer | Buyer task stats |
| GET | `/statistics/buyer/payment-stats` | Buyer | Buyer payment stats |
| GET | `/statistics/admin/task-stats` | Admin | Admin task stats |
| GET | `/statistics/admin/user-stats` | Admin | Admin user stats |
| GET | `/statistics/admin/revenue-stats` | Admin | Admin revenue stats |
| GET | `/statistics/admin/withdrawal-stats` | Admin | Admin withdrawal stats |
| GET | `/statistics/admin/top-tasks` | Admin | Admin top tasks |
| GET | `/statistics/admin/stats` | Admin | Admin overview stats |

### Notifications

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| GET | `/notifications` | Authenticated | Get notifications (paginated, optional unread filter) |
| PATCH | `/notifications/:id/read` | Authenticated | Mark a notification as read |
| PATCH | `/notifications/read-all` | Authenticated | Mark all notifications as read |

### Admin

| Method | Endpoint | Access | Description |
| ------ | -------- | ------ | ----------- |
| GET | `/admin/users` | Admin | Get all users |
| PATCH | `/admin/update-role/:id` | Admin | Update a user's role |
| DELETE | `/admin/delete-user/:id` | Admin | Delete a user |
| GET | `/admin/tasks` | Admin | Get all tasks |
| PATCH | `/admin/approve-task/:id` | Admin | Approve a task |
| PATCH | `/admin/reject-task/:id` | Admin | Reject a task |
| DELETE | `/admin/delete-task/:id` | Admin | Delete a task |
| GET | `/admin/withdraw-requests` | Admin | Get all withdrawal requests |
| PATCH | `/admin/approve-withdraw/:id` | Admin | Approve a withdrawal request |

## Database Schema

Database: `microEarnDB`

### Collections

#### users
| Field | Type | Description |
| ----- | ---- | ----------- |
| `email` | string | User email (unique) |
| `name` | string | Display name |
| `role` | string | `buyer` / `worker` / `admin` |
| `microCoins` | number | Coin balance |
| `photoURL` | string | Profile picture |
| `createdAt` | date | Account creation time |
| `lastLoggedInAt` | date | Last login time |

#### tasks
| Field | Type | Description |
| ----- | ---- | ----------- |
| `task_title` | string | Task title |
| `task_detail` | string | Rich text description (sanitized) |
| `submission_info` | string | Submission instructions |
| `category` | string | Task category |
| `task_image_url` | string | Task image |
| `required_workers` | number | Total workers needed |
| `total_workers` | number | Workers hired so far |
| `payable_amount` | number | Coins per worker |
| `completion_deadline` | date | Deadline |
| `posted_by` | string | Buyer email |
| `buyer_name` | string | Buyer display name |
| `status` | string | `pending` / `active` / `completed` |
| `createdAt` / `updatedAt` | date | Timestamps |

#### submissions
| Field | Type | Description |
| ----- | ---- | ----------- |
| `task_id` | string | Referenced task |
| `task_title` | string | Task title |
| `payable_amount` | number | Coins earned if approved |
| `worker_email` / `worker_name` | string | Worker identity |
| `buyer_email` / `buyer_name` | string | Buyer identity |
| `submission_details` | string | Work details |
| `proof_img` | string | Proof image URL |
| `status` | string | `pending` / `approved` / `rejected` |
| `submission_date` / `updatedAt` | date | Timestamps |

#### payments
| Field | Type | Description |
| ----- | ---- | ----------- |
| `transaction_id` | string | Stripe payment intent |
| `event_id` | string | Stripe event id (idempotency key) |
| `buyer_email` / `buyer_name` | string | Buyer identity |
| `coins_purchased` | number | Coins bought |
| `amount_paid` | number | Amount in USD |
| `payment_method` | string | Payment method |
| `status` | string | Payment status |
| `payment_date` / `createdAt` | date | Timestamps |

#### withdrawals
| Field | Type | Description |
| ----- | ---- | ----------- |
| `worker_email` / `worker_name` | string | Worker identity |
| `withdrawal_coin` | number | Coins withdrawn |
| `withdrawal_amount` | number | USD amount |
| `payment_system` | string | Payout method |
| `account_number` | string | Payout account |
| `status` | string | `pending` / `approved` / `rejected` |
| `withdraw_date` / `updatedAt` | date | Timestamps |

#### notifications
| Field | Type | Description |
| ----- | ---- | ----------- |
| `message` | string | Notification text |
| `toEmail` | string | Recipient |
| `actionRoute` | string | Link target |
| `time` | date | Sent time |
| `read` | boolean | Read flag |
| `readAt` | date | When read |

## Environment Variables

Create a `.env` file in the project root:

```
PORT=3000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...
FB_SERVICE_KEY=<base64-encoded Firebase service account JSON>
```

## Installation

```bash
git clone https://github.com/md-zeon/micro-earn-server.git
cd micro-earn-server
npm install
```

## Run Locally

Start the server (with `NODE_ENV=development` it also connects to MongoDB on boot):

```bash
npm start
```

Syntax-check all source files:

```bash
node --check app.js
```

## Deployment

The API is deployed on **Vercel** (`vercel.json`). For local testing, set `NODE_ENV=development`; production relies on the external MongoDB Atlas cluster.

## Testing & Verification

- All 26 server files pass `node --check`.
- Endpoints were cross-checked against the client's `src/api` hooks.
- Security fixes verified: server-side task coin charging/refunds, guarded withdrawal approval, and removal of the self-grant coin endpoint.

## Notes

- The Stripe webhook (`POST /payments/webhook`) is registered **before** `express.json()` and reads the raw body so signature verification works.
- Task creation deducts coins atomically and fails with `400` if the buyer's balance is insufficient.
- Deleting an active task refunds the cost of unfilled worker slots.
- Withdrawal approval uses a guarded atomic update (`updateOne({ microCoins: { $gte: coins } }, ...)`) so balances can never go negative.
- Coin credits from Stripe are idempotent per `event_id`.

## License

This project was created for educational purposes as part of the **Programming Hero Next Level Development** course.
