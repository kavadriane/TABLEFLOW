
const express = require("express");
const path = require("path");

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Temporary order storage
let orders = [];
let orderId = 1;

// Health check
app.get("/api", (req, res) => {
    res.json({
        message: "TABLEFLOW API is running!"
    });
});

// Create a new order
app.post("/api/orders", (req, res) => {
    const { tableNumber, items } = req.body;

    if (!tableNumber || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
            error: "Table number and at least one item are required."
        });
    }

    const order = {
        id: orderId++,
        tableNumber,
        items,
        status: "Received",
        version: 1,
        history: [{
            version: 1,
            action: "Order created",
            timestamp: new Date()
        }]
    };

    orders.push(order);

    res.status(201).json(order);
});

// Get all orders
app.get("/api/orders", (req, res) => {
    res.json(orders);
});

// Get one order
app.get("/api/orders/:id", (req, res) => {
    const order = orders.find(o => o.id === Number(req.params.id));

    if (!order) {
        return res.status(404).json({ error: "Order not found." });
    }

    res.json(order);
});

// Update preparation status
app.patch("/api/orders/:id/status", (req, res) => {
    const order = orders.find(o => o.id === Number(req.params.id));
    const { status } = req.body;

    const validStatuses = ["Received", "Preparing", "Ready", "Served"];

    if (!order) {
        return res.status(404).json({ error: "Order not found." });
    }

    if (!validStatuses.includes(status)) {
        return res.status(400).json({ error: "Invalid preparation status." });
    }

    order.status = status;

    res.json(order);
});

// Request an order modification
app.post("/api/orders/:id/modifications", (req, res) => {
    const order = orders.find(o => o.id === Number(req.params.id));
    const { items, affectsPreparation } = req.body;

    if (!order) {
        return res.status(404).json({ error: "Order not found." });
    }

    if (!Array.isArray(items) || items.length === 0 ||
        typeof affectsPreparation !== "boolean") {
        return res.status(400).json({ error: "Invalid modification request." });
    }

    const modification = {
        id: Date.now(),
        items,
        affectsPreparation,
        status: affectsPreparation ? "Pending" : "Applied",
        timestamp: new Date()
    };

    if (!affectsPreparation) {
        order.items = items;
        order.version++;
        order.history.push({
            version: order.version,
            action: "Simple modification applied",
            timestamp: new Date()
        });
    }

    order.pendingModification = affectsPreparation ? modification : null;

    res.status(201).json({
        message: affectsPreparation
            ? "Modification sent to kitchen for approval."
            : "Modification applied successfully.",
        order,
        modification
    });
});

// Kitchen accepts or rejects a modification
app.patch("/api/orders/:id/modifications/:modificationId", (req, res) => {
    const order = orders.find(o => o.id === Number(req.params.id));
    const { decision } = req.body;

    if (!order) {
        return res.status(404).json({ error: "Order not found." });
    }

    const modification = order.pendingModification;

    if (!modification ||
        modification.id !== Number(req.params.modificationId)) {
        return res.status(404).json({ error: "Pending modification not found." });
    }

    if (!["Accepted", "Rejected"].includes(decision)) {
        return res.status(400).json({ error: "Decision must be Accepted or Rejected." });
    }

    modification.status = decision;
    modification.timestamp = new Date();

    if (decision === "Accepted") {
        order.items = modification.items;
        order.version++;
        order.history.push({
            version: order.version,
            action: "Kitchen accepted modification",
            timestamp: new Date()
        });
    } else {
        order.history.push({
            version: order.version,
            action: "Kitchen rejected modification; original order retained",
            timestamp: new Date()
        });
    }

    order.pendingModification = null;

    res.json({ message: `Modification ${decision.toLowerCase()}.`, order });
});

// Start server
app.listen(PORT, () => {
    console.log(`TABLEFLOW server running at http://localhost:${PORT}`);
});
