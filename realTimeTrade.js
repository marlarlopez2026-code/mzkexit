const { MongoClient } = require("mongodb");
const { connectToRabbitHole } = require("./dataProvider/rabbitHoleData");

// MongoDB Configuration
const MONGODB_URL = "mongodb://127.0.0.1:27017";
const DATABASE_NAME = "rabbitHoleDB";
const COLLECTION_NAME = "realLiveTrade";

let mongoClient = null;
let db = null;
let collection = null;

async function connectToMongoDB() {
  try {
    mongoClient = new MongoClient(MONGODB_URL);
    await mongoClient.connect();
    console.log("Connected to MongoDB");

    db = mongoClient.db(DATABASE_NAME);
    collection = db.collection(COLLECTION_NAME);

    // Create indexes for better query performance
    await collection.createIndex({ timestamp: 1 });
    await collection.createIndex({ symbol: 1, timestamp: 1 });

    return true;
  } catch (error) {
    console.error("MongoDB connection error:", error);
    return false;
  }
}

async function saveTradeToMongoDB(tradeData) {
  if (!collection) {
    console.error("MongoDB collection not initialized");
    return false;
  }

  try {
    // Add additional metadata
    const enrichedTrade = {
      ...tradeData,
      insertedAt: new Date(),
      source: "rabbithole_realtime",
    };

    await collection.insertOne(enrichedTrade);
    console.log(
      `Trade saved: ${tradeData.symbol} - Price: ${tradeData.price}, Qty: ${tradeData.quantity}, Side: ${tradeData.side}`
    );
    return true;
  } catch (error) {
    console.error("Error saving trade to MongoDB:", error);
    return false;
  }
}

function onTradeUpdate(tradeData) {
  console.log("Raw trade data received:", JSON.stringify(tradeData, null, 2));
  console.log("Data type:", typeof tradeData);
  console.log("Keys available:", Object.keys(tradeData || {}));

  // Validate trade data structure
  if (tradeData && tradeData.price && tradeData.quantity && tradeData.side) {
    console.log("✅ Valid trade data - saving to MongoDB");
    saveTradeToMongoDB(tradeData);
  } else {
    console.warn(
      "❌ Invalid trade data structure - missing price/quantity/side"
    );
    console.warn("Expected: {price, quantity, side}, Got:", tradeData);
  }
}

async function startRealTimeTradeCapturer(symbol = "NQU5") {
  console.log(`Starting Real-Time Trade Capturer for ${symbol}...`);

  // Connect to MongoDB first
  const mongoConnected = await connectToMongoDB();
  if (!mongoConnected) {
    console.error("Failed to connect to MongoDB. Exiting...");
    process.exit(1);
  }

  try {
    // Connect to RabbitHole WebSocket for trades
    console.log(`Attempting to connect to RabbitHole WebSocket...`);
    console.log(`Symbol: ${symbol}, Mode: ticks`);

    const ws = await connectToRabbitHole(onTradeUpdate, symbol, "ticks");

    console.log(`✅ Connected! Listening for ${symbol} trade data...`);
    console.log("Press Ctrl+C to stop");

    // Add additional WebSocket event logging
    ws.on("close", (code, reason) => {
      console.log(`❌ WebSocket closed. Code: ${code}, Reason: ${reason}`);
    });

    ws.on("error", (error) => {
      console.log(`❌ WebSocket error:`, error);
    });

    // Graceful shutdown
    process.on("SIGINT", async () => {
      console.log("\n🛑 Shutting down Real-Time Trade Capturer...");

      if (ws && ws.readyState === 1) {
        // WebSocket.OPEN
        ws.close();
      }

      if (mongoClient) {
        await mongoClient.close();
        console.log("MongoDB connection closed");
      }

      process.exit(0);
    });
  } catch (error) {
    console.error("❌ Connection error:", error);
    process.exit(1);
  }
}

// Export functions for potential use in other modules
module.exports = {
  startRealTimeTradeCapturer,
  connectToMongoDB,
  saveTradeToMongoDB,
};

// Start the capturer if this file is run directly
if (require.main === module) {
  // Get symbol from command line arguments or use default
  const symbol = process.argv[2] || "NQU5";
  console.log(`Starting with symbol: ${symbol}`);
  startRealTimeTradeCapturer(symbol).catch(console.error);
}
