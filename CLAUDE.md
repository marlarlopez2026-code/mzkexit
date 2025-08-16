# CLAUDE.md - RabbitHole Trading System Documentation

This file provides comprehensive guidance to Claude Code (claude.ai/code) when working with the RabbitHole algorithmic trading system.

## 🚀 Quick Start Commands

```bash
# IMPORTANT: Start MongoDB first (required for all operations)
# Windows: net start MongoDB (as Administrator)
# Linux/WSL: sudo systemctl start mongod
# Mac: brew services start mongodb-community
# Manual: mongod --dbpath ~/data/db

# Start the main trading system launcher (Interactive CLI)
node RHstrategy.js

# Start the backtesting UI server (opens on port 3000)
npm run start-server
# Then open browser: http://localhost:3000

# Run the Python charting service (required for data visualization)
npm run barChart

# MongoDB connection string
# mongodb://localhost:27017/rabbitHoleDB
```

## 📊 System Overview

RabbitHole is a sophisticated dual-strategy algorithmic trading system designed for futures markets, specializing in E-mini contracts (NQ, ES, YM, RTY). The system features parallel backtesting capabilities, real-time trading, and multiple data provider integrations.

### Key Features
- **Dual Trading Strategies**: ZenFlow (EMA/RSI) and RenFlow (Renko/CVD)
- **Multi-threaded Backtesting**: Parallel parameter optimization
- **Live Trading**: Tradovate API integration with simulated broker option
- **Multiple Data Providers**: RabbitHole, BarChart, and Polygon.io
- **Web UI**: Real-time monitoring with Server-Sent Events
- **AI Analysis**: GPT-powered trade analysis and optimization

## 🎯 Trading Strategies

### 1. ZenFlow Strategy
**Files**: `backTester/zenStrategy.js`, `liveTrader/zenFlowLive.js`

**Core Logic**:
- EMA (Exponential Moving Average) crossover signals
- RSI (Relative Strength Index) confirmation filter
- Volume-based position sizing
- Trailing stop-loss mechanism

**Configuration Parameters**:
```javascript
{
  fastLength: 5-50,        // Fast EMA period
  slowLength: 20-200,      // Slow EMA period
  rsiLength: 14-30,        // RSI calculation period
  rsiOverbought: 60-80,    // Overbought threshold
  rsiOversold: 20-40,      // Oversold threshold
  stopLossPoints: 10-50,   // Initial stop loss
  trailActivatePoints: 20-100,  // Trailing stop activation
  trailingStopPercent: 10-50    // Trail distance percentage
}
```

### 2. RenFlow Strategy
**Files**: `backTester/renStrategy.js`, `liveTrader/renFlowLive.js`

**Core Logic**:
- Renko block formation for trend detection
- CVD (Cumulative Volume Delta) reversal signals
- ATR-based dynamic box sizing
- Momentum-based exit signals

**Configuration Parameters**:
```javascript
{
  atrPeriod: 2-20,              // ATR calculation period
  boxSizeMultiplier: 0.25-5,    // Renko box size (ATR multiple)
  minSameDirection: 1-4,         // Blocks for entry signal
  minReversalBlocks: 1-4,        // Blocks for reversal
  orderSizeMaxValue: 100-50000,  // Position size base
  useVolumeMin: true/false,      // Volume filter toggle
  volumeMin: 10-100,            // Minimum volume threshold
  earlyExit: true/false         // 1-minute precision exits
}
```

## 🏗️ System Architecture

### Directory Structure
```
rabbitHole/
├── backTester/               # Backtesting engines
│   ├── zenStrategy.js        # ZenFlow strategy logic
│   ├── renStrategy.js        # RenFlow strategy logic
│   ├── zenBackTester.js      # ZenFlow backtest runner
│   ├── renBackTester.js      # RenFlow backtest runner
│   └── helpers/
│       └── aiAnalysis.js     # AI-powered trade analysis
│
├── liveTrader/               # Live trading modules
│   ├── zenFlowLive.js        # ZenFlow live execution
│   ├── renFlowLive.js        # RenFlow live execution
│   ├── simBroker.js          # Simulated broker for testing
│   └── tradeModel.js         # MongoDB trade model
│
├── dataProvider/             # Data source integrations
│   ├── rabbitHoleData.js     # RabbitHole feed
│   ├── bcHistorical.js       # BarChart integration
│   ├── polygonData.js        # Polygon.io integration (WORKING)
│   ├── topTenFutures.js      # Top volume futures scanner
│   └── POLYGON_INTEGRATION_GUIDE.md
│
├── src/                      # Core modules
│   ├── polygonAPI.js         # Polygon API wrapper (DEPRECATED - has bug)
│   ├── tradovateAPI.js       # Tradovate broker API
│   ├── futuresDataAPI.js     # Unified futures data API
│   ├── contractSpecs.js      # Smart contract specifications
│   ├── cvdReversalModule.js  # CVD analysis engine
│   └── localCandles/         # Local data management
│
├── backTest_UI/              # Web interface
│   ├── server.js             # Express SSE server
│   ├── rabbitHole.html       # Main UI
│   ├── detectStrategy.js     # Strategy execution
│   └── topTenSymbols.json   # Symbol cache
│
└── RHstrategy.js            # Main entry point (CLI)
```

### Core Architectural Patterns

#### 1. Worker Thread Architecture
Backtesting uses Node.js Worker threads for parallel processing:
```javascript
// Main thread spawns workers for each parameter combination
const worker = new Worker('./backTester/zenBackTester.js', {
  workerData: { config, params }
});
```

#### 2. SSE (Server-Sent Events) Communication
Real-time updates from server to web UI:
```javascript
// Server broadcasts updates
sseClients.forEach(client => {
  client.write(`data: ${JSON.stringify(message)}\n\n`);
});
```

#### 3. CVD Analysis Module
Sophisticated volume analysis with momentum tracking:
```javascript
{
  shortTermWindow: 10,    // Recent momentum
  longTermWindow: 30,     // Trend momentum
  dynamicThreshold: true, // Adaptive thresholds
  positionAware: true     // Position-based signals
}
```

## 🔧 Configuration & Environment

### Environment Variables (.env)
```bash
# Data Provider API Keys
POLYGON_API_KEY=WIgK9QspMjvuFCtUHkLuVur58GSdJzg1
BARCHART_API_KEY=your_barchart_key

# Trading Configuration
TRADING_SYMBOL=NQU5              # Active futures contract
TRADING_TIMESPAN=1m               # Candle timeframe
DATA_PROVIDER=polygon             # rabbitHole | barChart | polygon
TRADING_MODE=sim                  # live | sim

# Tradovate Credentials (for live trading)
TRADOVATE_USERNAME=your_username
TRADOVATE_PASSWORD=your_password
TRADOVATE_DEVICE_ID=your_device_id
TRADOVATE_APP_ID=your_app_id
TRADOVATE_APP_VERSION=1.0

# System Settings
MONGODB_URI=mongodb://localhost:27017/rabbitHoleDB
PORT=3000
NODE_ENV=development
```

### MongoDB Collections
- **localCandles**: Historical price data cache
- **trades**: Executed trade records
- **backtestResults**: Strategy performance metrics
- **topSymbols**: Cached top volume futures

## 📡 Data Provider Integration

### RabbitHole Data (Default)
- Custom data feed implementation
- Direct MongoDB storage
- Optimized for backtesting

### BarChart Integration
- OpenFeed SDK for real-time data
- Historical data via REST API
- Symbol format: Standard futures (ESU5, NQU5)

### Polygon.io Integration (FIXED - August 15, 2025)
**Status**: ✅ FULLY OPERATIONAL

**Recent Fix Applied**:
- **Problem**: `src/polygonAPI.js` was using `stocks.aggregates()` for futures
- **Solution**: Updated imports to use `dataProvider/polygonData.js` which correctly uses futures endpoint

**Working Configuration**:
```javascript
// dataProvider/polygonData.js - CORRECT IMPLEMENTATION
// Detects futures: /^[A-Z]{1,4}[FGHJKMNQUVXZ]\d{1,2}$/
// Uses endpoint: https://api.polygon.io/futures/vX/aggs/{symbol}
// Auth: Bearer token in headers
```

**Capabilities**:
- ✅ WebSocket real-time data (all timeframes)
- ✅ Historical daily data (unlimited)
- ✅ Historical 1-minute data (T+1 delay)
- ❌ Historical 5m/1h data (requires pro plan)
- ❌ Today's intraday historical (use WebSocket)

**Symbol Format**: Direct futures symbols (ESU5, NQU5, CLU5)
- NO conversion needed
- NO I:XX00 format

## 🚦 Data Flow Architecture

### Historical Data Flow
```
User Request → 
Strategy Module → 
Data Provider Selection →
  ├── RabbitHole → MongoDB
  ├── BarChart → REST API → Transform → MongoDB
  └── Polygon → Futures API → Transform → MongoDB
```

### Real-time Data Flow
```
Market Data →
  ├── OpenFeed SDK (BarChart)
  └── WebSocket (Polygon)
      ↓
Local Candle Storage (MongoDB)
      ↓
Strategy Processing
      ↓
Signal Generation
      ↓
Trade Execution (Tradovate/SimBroker)
```

### Top 10 Futures Discovery
```
UI "Find Top 10" →
futuresDataAPI.findTopten(provider) →
Provider API Call →
contractSpecs enrichment →
Update contractSpecs.json →
Return to UI with valuePerPoint
```

## 🎮 Usage Workflows

### 1. Running a Backtest
```bash
# Method 1: Interactive CLI
node RHstrategy.js
# Select: Strategy → Data Provider → Symbol → Parameters

# Method 2: Web UI
npm run start-server
# Open http://localhost:3000
# Configure parameters and click "Dive Down The Rabbit Hole"
```

### 2. Live Trading Setup
```bash
# Configure .env with Tradovate credentials
# Start MongoDB
mongod --dbpath ~/data/db

# Run live trader
node liveTrader/zenFlowLive.js
# Or
node liveTrader/renFlowLive.js
```

### 3. Simulated Trading (Testing)
```bash
# Set TRADING_MODE=sim in .env
node RHstrategy.js
# Select: Simulated mode
```

## 🛠️ Recent Updates & Fixes

### August 15, 2025 - Polygon API Fix
**Issue**: Backtest failing with "Cannot read properties of undefined (reading 'aggregates')"

**Root Cause**: 
- `src/polygonAPI.js` incorrectly used `polygonRest.stocks.aggregates()` for futures
- Should use futures-specific endpoint: `/futures/vX/aggs/`

**Fix Applied**:
1. Updated `backTester/renStrategy.js` line 5
2. Updated `backTester/zenStrategy.js` line 5
3. Changed import from `../src/polygonAPI` to `../dataProvider/polygonData`

**Result**: ✅ Polygon data fetching now works correctly for all futures symbols

### August 2025 - Architecture Refactoring
1. **Module Separation**
   - Separated Polygon API from tradovateAPI.js
   - Created independent futuresDataAPI.js
   - Implemented smart contractSpecs.js

2. **CommonJS Standardization**
   - Removed all ESM modules (polygonDataESM.mjs, POLY.JS)
   - Consistent require() syntax throughout

3. **Real-time Data Focus**
   - Eliminated hardcoded values
   - Dynamic fetching from providers
   - Auto-updating contract specifications

## 🐛 Troubleshooting

### Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| "MongoDB connection failed" | Start MongoDB: `mongod --dbpath ~/data/db` |
| "Polygon not authorized" | Check API key and subscription level |
| "Symbol not found" | Use correct format: ESU5, not I:ES00 |
| "No candles returned" | Verify date range is not today (T+1 for 1m data) |
| "Rate limit exceeded" | Add delays between API calls |
| "Worker thread error" | Check available system memory |

### Debug Commands
```bash
# Test Polygon connection
node -e "
const { fetchPolygonData } = require('./dataProvider/polygonData');
fetchPolygonData('ESU5', '1d', '2025-08-01', '2025-08-14')
  .then(d => console.log('Success:', d.length, 'candles'))
  .catch(console.error);
"

# Test MongoDB connection
mongo rabbitHoleDB --eval "db.stats()"

# Check top 10 futures
node dataProvider/topTenFutures.js
```

## 📈 Performance Optimization

### Memory Management
- Batch processing: 500 candles at a time
- Memory buffer limit: 2000 items
- Flush interval: 15 seconds
- Worker thread recycling

### Backtesting Speed
- Parallel processing with Worker threads
- MongoDB bulk inserts
- Cached contract specifications
- Optimized data transformations

### Real-time Latency
- WebSocket connections for live data
- Local candle aggregation
- Minimal API calls during trading
- Pre-calculated indicators

## 🔐 Security Considerations

1. **API Keys**: Store in .env file, never commit
2. **MongoDB**: Use authentication in production
3. **Tradovate**: Secure credential storage
4. **WebSocket**: SSL/TLS connections only
5. **Error Handling**: No sensitive data in logs

## 📚 Additional Resources

- [Polygon.io Futures Docs](https://polygon.io/docs/options/getting-started)
- [Tradovate API Reference](https://api.tradovate.com/)
- [BarChart OpenFeed SDK](https://www.barchart.com/solutions/data/market)
- [MongoDB Node.js Driver](https://mongodb.github.io/node-mongodb-native/)

## 🎯 Future Enhancements (Roadmap)

1. **Strategy Improvements**
   - Machine learning signal validation
   - Multi-timeframe analysis
   - Options strategies integration

2. **Infrastructure**
   - Kubernetes deployment
   - Redis caching layer
   - Prometheus monitoring

3. **Data Sources**
   - Interactive Brokers integration
   - Binance futures support
   - Custom indicator library

## 📞 Support & Maintenance

- **Issues**: Check error logs in `logs/` directory
- **Database**: Regular MongoDB backups recommended
- **Updates**: Pull latest changes and run `npm install`
- **Testing**: Use simulated mode before live trading

---

Last Updated: August 15, 2025
Version: 2.0.0
Status: Production Ready with Polygon Fix Applied 🚀