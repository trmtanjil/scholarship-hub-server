const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const admin = require("firebase-admin");

//port
const PORT = process.env.PORT || 5000;

//stripe secret key
const stripe = require("stripe")(process.env.PAYMENT_GETWAY_KEY);

//middle were
const app = express();
app.use(cors());
app.use(express.json());

//fire base require

const decodedKey = Buffer.from(process.env.FB_SERVICE_KEY, "base64").toString(
  "utf-8"
);

const serviceAccount = JSON.parse(decodedKey);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

//mongodb start

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@trmcamp0.7libfgs.mongodb.net/?retryWrites=true&w=majority&appName=trmcamp0`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    // await client.connect();

    const database = client.db("scholarshipDB");
    const scholarshipCollection = database.collection("scholarships");
    const reviewCollection = database.collection("reviews");
    const paymentsCollection = database.collection("payments");
    const appliedScholarshipCollection = database.collection(
      "appliedScholarships"
    );
    const usersCollection = database.collection("users");

    //verfy tocken

    const verifyFBToken = async (req, res, next) => {
      const authHeader = req.headers.authorization;

      if (!authHeader) {
        return res.status(401).send({ message: "Unauthorized access" });
      }

      const token = authHeader.split(" ")[1];
      if (!token) {
        return res.status(401).send({ message: "Unauthorized access" });
      }

      try {
        const decoded = await admin.auth().verifyIdToken(token); // ✅ Correct function name
        req.decoded = decoded; // If you need email later: req.decoded.email
        next();
      } catch (error) {
        console.error("Token verification failed:", error);
        return res.status(403).send({ message: "Forbidden access" });
      }
    };

    //verify admin
    const verifyAdmin = async (req, res, next) => {
      const email = req.decoded.email;
      const query = { email };
      const user = await usersCollection.findOne(query);
      if (!user || user.role !== "admin") {
        return res.status(403).send({ message: "forbidden access" });
      }
      next();
    };

    //user api start

    app.post("/users", async (req, res) => {
      const email = req.body.email;
      const userExists = await usersCollection.findOne({ email });
      if (userExists) {
        return res.send({ message: "User already exists", status: "exists" });
      }
      const user = req.body;
      const result = await usersCollection.insertOne(user);
      res.send(result);
    });

    // Get all users
    app.get("/users", verifyFBToken, async (req, res) => {
      const users = await usersCollection.find().toArray();
      res.send(users);
    });

    // ✅ Get User Info by Email
    app.get("/users/email/:email", async (req, res) => {
      try {
        const email = req.params.email;
        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res.status(404).send({ message: "User not found" });
        }

        res.send(user);
      } catch (error) {
        console.error("Failed to get user:", error);
        res
          .status(500)
          .send({ message: "Failed to get user", error: error.message });
      }
    });
    app.get("/users/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email: email });
      res.send({ role: user?.role });
    });

    // Example backend route (Express)
    app.get("/users/role/:email", async (req, res) => {
      const email = req.params.email;
      const user = await usersCollection.findOne({ email });
      res.send({ role: user?.role });
    });

    // Update user role
    app.patch("/users/role/:id", async (req, res) => {
      const id = req.params.id;
      const { role } = req.body;
      const result = await usersCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { role } }
      );
      res.send(result);
    });

    // Delete user
    app.delete("/users/:id", async (req, res) => {
      const id = req.params.id;
      const result = await usersCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });

    //scholarship data add api start

    // 🚀 POST: Add Scholarship
    app.post("/scholarships", async (req, res) => {
      try {
        const scholarshipData = req.body;
        const result = await scholarshipCollection.insertOne(scholarshipData);
        res.send(result);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to add scholarship" });
      }
    });

    app.get("/scholarships", async (req, res) => {
      try {
        const scholarships = await scholarshipCollection.find().toArray();
        res.send(scholarships);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to fetch scholarships" });
      }
    });

    // GET: Top Scholarships (Low application fees & Recent post)
    app.get("/top-scholarships", async (req, res) => {
      try {
        const scholarships = await scholarshipCollection
          .find()
          .sort({ applicationFees: 1, postDate: -1 }) // Low application fees ASC & Recent post DESC
          .limit(6)
          .toArray();

        res.send(scholarships);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to fetch top scholarships" });
      }
    });

    app.get("/scholarshipss", async (req, res) => {
      try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 6;
        const search = req.query.search || "";
        const skip = (page - 1) * limit;

        const query = {
          $or: [
            { scholarshipName: { $regex: search, $options: "i" } },
            { universityName: { $regex: search, $options: "i" } },
            { scholarshipCategory: { $regex: search, $options: "i" } },
          ],
        };

        const total = await scholarshipCollection.countDocuments(query);
        const result = await scholarshipCollection
          .find(query)
          .skip(skip)
          .limit(limit)
          .toArray();

        res.send({ result, total });
      } catch (error) {
        console.error("Error fetching scholarships:", error);
        res.status(500).send({ message: "Failed to fetch scholarships" });
      }
    });

    //scholership details api
    // Get Single Scholarship
    app.get("/scholarships/:id", async (req, res) => {
      const id = req.params.id;
      const result = await scholarshipCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    // Update a scholarship by ID
    app.put("/scholarships/:id", async (req, res) => {
      const { id } = req.params;
      const updatedData = req.body;
      delete updatedData._id;

      const result = await scholarshipCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updatedData }
      );

      res.send(result);
    });

    // DELETE: Delete a scholarship by ID
    app.delete("/scholarships/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };

      try {
        const result = await scholarshipCollection.deleteOne(query);
        res.send(result);
      } catch (error) {
        console.error("Delete Error:", error);
        res.status(500).send({ message: "Failed to delete scholarship." });
      }
    });

    // Get Reviews by Scholarship ID
    app.get("/reviews/:scholarshipId", verifyFBToken, async (req, res) => {
      const scholarshipId = req.params.scholarshipId;
      const result = await reviewCollection.find({ scholarshipId }).toArray();
      res.send(result);
    });

    app.get("/reviews", verifyFBToken, async (req, res) => {
      try {
        const result = await reviewCollection.find().toArray();
        res.send(result);
      } catch (error) {
        console.error("Failed to fetch reviews", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });

    // DELETE review by ID
    app.delete("/reviews/:id", verifyFBToken, async (req, res) => {
      try {
        const id = req.params.id;

        const result = await reviewCollection.deleteOne({
          _id: new ObjectId(id),
        });

        if (result.deletedCount === 1) {
          res.json({ message: "Review deleted successfully" });
        } else {
          res.status(404).json({ error: "Review not found" });
        }
      } catch (error) {
        console.error("Failed to delete review:", error);
        res.status(500).json({ error: "Internal server error" });
      }
    });

    //start mayment system emplyment

    app.post("/create-payment-intent", async (req, res) => {
      const amountInCents = req.body.amountInCents;
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amountInCents, // Amount in cents
        currency: "usd",
        payment_method_types: ["card"],
      });
      res.send({ clientSecret: paymentIntent.client_secret });
    });

    app.post("/payments", async (req, res) => {
      try {
        const { scholarId, amount, transactionId, email, paymentMethod } =
          req.body;

        const paymentDoc = {
          scholarId: scholarId,
          amount: amount,
          transactionId: transactionId,
          email: email,
          paymentMethod: paymentMethod,
          payment_status: "paid", // 🔔 Add here if needed
          payment_date: new Date().toISOString(),
        };

        const paymentResult = await paymentsCollection.insertOne(paymentDoc);

        res.send({
          success: true,
          message: "Payment recorded successfully",
          paymentId: paymentResult.insertedId,
          paymentDoc,
        });
      } catch (error) {
        console.error("Payment Processing Error:", error);
        res.status(500).send({
          success: false,
          message: "Failed to record payment",
          error: error.message,
        });
      }
    });

    app.get("/payments", async (req, res) => {
      try {
        const email = req.query.email;

        console.log("payment decoded", req.decoded);
        if (req.decoded.email !== email) {
          return res.status(403).send({ message: "forbidden access" });
        }

        let query = {};
        if (email) {
          query = { email }; // Filter by user email
        }
        console.log("payment in server", req.headers);

        const payments = await paymentsCollection
          .find(query)
          .sort({ payment_date: -1 })
          .toArray();
        res.send(payments);
      } catch (error) {
        console.error(error);
        res.status(500).send({ message: "Failed to fetch payments", error });
      }
    });

    app.get("/payments/check", async (req, res) => {
      const { email, scholarId } = req.query;

      const payment = await paymentsCollection.findOne({ email, scholarId });

      res.send({ alreadyPaid: !!payment });
    });

    // Server-side route: /admin/payment-stats
    app.get("/admin/payment-stats", async (req, res) => {
      try {
        const stats = await paymentsCollection
          .aggregate([
            {
              $group: {
                _id: "$paymentMethod",
                totalAmount: { $sum: { $toDouble: "$amount" } },
                count: { $sum: 1 },
              },
            },
            {
              $sort: { totalAmount: -1 },
            },
          ])
          .toArray();

        const totalPayments = await paymentsCollection.countDocuments();
        const totalRevenue = await paymentsCollection
          .aggregate([
            {
              $group: {
                _id: null,
                total: { $sum: { $toDouble: "$amount" } },
              },
            },
          ])
          .toArray();

        res.send({
          totalRevenue: totalRevenue[0]?.total || 0,
          totalPayments,
          stats,
        });
      } catch (err) {
        res.status(500).send({ error: "Failed to get payment stats" });
      }
    });

    //appliedScholarshipCollection start

    app.post("/applied-scholarships", async (req, res) => {
      try {
        const application = req.body;
        const result = await appliedScholarshipCollection.insertOne(
          application
        );
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to submit application" });
      }
    });

    app.get("/applied-scholarships/:id", async (req, res) => {
      console.log("bewal token ", req.headers);
      const id = req.params.id;
      const result = await appliedScholarshipCollection.findOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    // ✅ Correct single GET route
    app.get("/applied-scholarships", async (req, res) => {
      const email = req.query.email;

      const query = email ? { userEmail: email } : {}; // moderator এর জন্য email নাই
      try {
        const applications = await appliedScholarshipCollection
          .find(query)
          .toArray();
        res.send(applications);
      } catch (error) {
        console.error("Error fetching applications", error);
        res.status(500).send({ message: "Server error" });
      }
    });

    // ✅ Check if user already applied for this scholarship
    app.get("/applied-scholarships/check", async (req, res) => {
      const { email, scholarshipId } = req.query;
      const result = await appliedCollection.findOne({ email, scholarshipId });
      res.send({ alreadyApplied: !!result });
    });

    app.patch("/applied-scholarships/:id", async (req, res) => {
      const id = req.params.id;
      const { _id, ...updateData } = req.body; // ❌ _id বাদ দিয়ে বাকি ডেটা নিচ্ছি

      const filter = { _id: new ObjectId(id) };
      const updateDoc = {
        $set: updateData,
      };

      const result = await appliedScholarshipCollection.updateOne(
        filter,
        updateDoc
      );
      res.send(result);
    });

    // PUT route for adding/updating feedback
    app.put("/applied-scholarships/feedback/:id", async (req, res) => {
      const { id } = req.params;
      const { feedback } = req.body;

      const result = await appliedScholarshipCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { feedback } }
      );

      res.send(result);
    });

    // Cancel application by moderator
    app.put("/applied-scholarships/cancel/:id", async (req, res) => {
      const { id } = req.params;

      const result = await appliedScholarshipCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: { status: "rejected" } }
      );

      res.send(result);
    });
    // DELETE /applied-scholarships/:id
    app.delete("/applied-scholarships/:id", async (req, res) => {
      const id = req.params.id;

      try {
        const result = await appliedScholarshipCollection.deleteOne({
          _id: new ObjectId(id),
        });
        res.send(result);
      } catch (error) {
        console.error("Error deleting application:", error);
        res.status(500).send({ message: "Failed to delete application" });
      }
    });

    // server side rechart
    app.get("/admin/application-stats", async (req, res) => {
      const stats = await appliedScholarshipCollection
        .aggregate([
          {
            $group: {
              _id: "$status",
              count: { $sum: 1 },
            },
          },
        ])
        .toArray();

      res.send(stats);
    });

    //start revew system
    app.post("/reviews", async (req, res) => {
      try {
        const review = req.body;
        const result = await reviewCollection.insertOne(review);
        res.send(result);
      } catch (error) {
        res.status(500).send({ message: "Failed to submit review" });
      }
    });

    // Get My Reviews by Email
    app.get("/reviews", async (req, res) => {
      const email = req.query.email;
      const result = await reviewCollection
        .find({ userEmail: email })
        .toArray();
      res.send(result);
    });

    // GET average rating for a scholarship
    app.get("/reviews/average-rating/:scholarshipId", async (req, res) => {
      const { scholarshipId } = req.params;

      const reviews = await reviewCollection.find({ scholarshipId }).toArray();

      if (!reviews.length) {
        return res.send({ averageRating: 0 });
      }

      const total = reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
      const avg = total / reviews.length;

      res.send({ averageRating: avg.toFixed(1) });
    });

    // Update Review
    app.patch("/reviews/:id", async (req, res) => {
      const id = req.params.id;
      const updated = req.body;
      const result = await reviewCollection.updateOne(
        { _id: new ObjectId(id) },
        { $set: updated }
      );
      res.send(result);
    });

    // Delete Review
    app.delete("/reviews/:id", async (req, res) => {
      const id = req.params.id;
      const result = await reviewCollection.deleteOne({
        _id: new ObjectId(id),
      });
      res.send(result);
    });

    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
  } finally {
    // Ensures that the client will close when you finish/error
    // await client.close();
  }
}
run().catch(console.dir);

//semple
app.get("/", (req, res) =>
  res.send("Scholarship Management System API Running")
);

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
