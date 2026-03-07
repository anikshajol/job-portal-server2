const express = require("express");
const app = express();
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const port = process.env.PORT || 5000;
const admin = require("firebase-admin");
require("dotenv").config();

//middleware
app.use(
  cors({
    origin: ["http://localhost:5173"],
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

// token verify;

const verifyToken = (req, res, next) => {
  const token = req?.cookies?.token;

  if (!token) {
    return res.status(401).send({ message: "Unauthorized access" });
  }

  jwt.verify(token, process.env.JWT_ACCESS_SECRET, (err, decoded) => {
    if (err) {
      return res.status(401).send({ message: "Unauthorized access" });
    }
    console.log(decoded);
    req.decoded = decoded;
    next();
  });
};

var serviceAccount = require("path/to/serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

// mongodb

const uri = `mongodb+srv://${process.env.DB_USERNAME}:${process.env.DB_PASS}@cluster0.jvuz9id.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
  tls: true,
});

async function run() {
  try {
    await client.connect();
    const jobsCollection = client.db("jobPortal-2").collection("jobs");
    const applicationsCollection = client
      .db("jobPortal-2")
      .collection("application");

    // jwt token related api

    app.post("/jwt", async (req, res) => {
      const { email } = req.body;
      const user = { email };
      const token = jwt.sign(user, process.env.JWT_ACCESS_SECRET, {
        expiresIn: "1d",
      });

      res.cookie("token", token, {
        httpOnly: true,
        secure: false,
        sameSite: "none",
      });

      res.send({ success: true });
    });

    // jobs api
    app.get("/jobs", async (req, res) => {
      const email = req.query?.email;
      // console.log("inside job api", req.cookies);

      const query = {};
      if (email) {
        query.hr_email = email;
      }
      const result = await jobsCollection.find(query).toArray();
      res.send(result);
    });

    // for counting applicants

    app.get("/jobs/applications", verifyToken, async (req, res) => {
      const email = req.query.email;
      const query = { hr_email: email };
      // console.log("inside job api", req.cookies);
      if (email !== req.decoded.email) {
        return res.status(403).send({ message: "Forbidden access" });
      }
      const jobs = await jobsCollection.find(query).toArray();

      for (let job of jobs) {
        const applicationsQuery = { jobId: job._id.toString() };
        const applicationCount =
          await applicationsCollection.countDocuments(applicationsQuery);
        job.applicationCount = applicationCount;
      }
      res.send(jobs);
    });

    app.get("/jobs/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await jobsCollection.findOne(query);
      res.send(result);
    });

    app.post("/jobs", async (req, res) => {
      const jobs = req.body;
      const query = {
        title: jobs.title,
        company: jobs.company,
      };

      const isExist = await jobsCollection.findOne(query);

      if (isExist) {
        return res.status(400).send({ message: "This job already exist" });
      }

      // console.log(req.body);
      const result = await jobsCollection.insertOne(jobs);
      res.send(result);
    });

    // job application api
    app.get("/applications", async (req, res) => {
      const email = req.query?.email;
      console.log("inside application", req.cookies);
      const query = {
        email: email,
      };
      const result = await applicationsCollection.find(query).toArray();
      // console.log(result);

      for (const application of result) {
        const jobId = application.jobId;
        const jobQuery = { _id: new ObjectId(jobId) };
        const job = await jobsCollection.findOne(jobQuery);
        // console.log(job);
        application.title = job.title;
        application.company = job.company;
        application.logo = job.company_logo;
        // console.log(application);
      }

      res.send(result);
    });

    app.get("/applications/job/:jobId", async (req, res) => {
      const job_id = req.params.jobId;
      const query = { jobId: job_id };
      // console.log(query);
      const result = await applicationsCollection.find(query).toArray();
      // console.log(result);

      res.send(result);
    });

    app.post("/applications", async (req, res) => {
      const application = req.body;
      const query = {
        email: application.email,
        jobId: application.jobId,
      };

      const isApplied = await applicationsCollection.findOne(query);

      if (isApplied) {
        return res
          .status(400)
          .send({ message: "You have already applied for this job." });
      }

      const result = await applicationsCollection.insertOne(application);

      res.send(result);
      // console.log(result);
    });

    app.patch("/applications/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };

      const update = {
        $set: {
          status: req.body.status,
        },
      };
      const result = await applicationsCollection.updateOne(filter, update);
      // console.log(update);
      res.send(result);
    });

    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!",
    );
  } finally {
    // await client.close();
  }
}

app.get("/", (req, res) => {
  res.send("Hello Server");
});

app.listen(port, () => {
  console.log(`Server is running from ${port}`);
});

run().catch(console.dir());
