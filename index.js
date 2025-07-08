const express = require("express");
const cors = require("cors");
require("dotenv").config();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");

//port
const PORT = process.env.PORT || 5000;

//middle were
const app = express();
app.use(cors());
app.use(express.json());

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
    await client.connect();
    const database = client.db("scholarshipDB");
    const scholarshipCollection = database.collection("scholarships");
    const reviewCollection = database.collection("reviews")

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



    //scholership details api 
    // Get Single Scholarship
app.get('/scholarships/:id', async (req, res) => {
  const id = req.params.id;
  const result = await scholarshipCollection.findOne({ _id: new ObjectId(id) });
  res.send(result);
});

// Get Reviews by Scholarship ID
app.get('/reviews/:scholarshipId', async (req, res) => {
  const scholarshipId = req.params.scholarshipId;
  const result = await reviewCollection.find({ scholarshipId }).toArray();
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
