# 🚀 Sistema de Trading en Vivo - RabbitHole

## 📋 Índice
1. [Arquitectura General](#arquitectura-general)
2. [Flujo de Datos en Tiempo Real](#flujo-de-datos-en-tiempo-real)
3. [ZenFlow Live - Trading con EMA/RSI](#zenflow-live---trading-con-emarsi)
4. [RenFlow Live - Trading con Renko/CVD](#renflow-live---trading-con-renkocvd)
5. [Integración con Tradovate](#integración-con-tradovate)
6. [Sistema de Simulación](#sistema-de-simulación)
7. [Proveedores de Datos](#proveedores-de-datos)
8. [Gestión de Posiciones](#gestión-de-posiciones)
9. [Configuración del Sistema](#configuración-del-sistema)
10. [Proceso de Inicio](#proceso-de-inicio)
11. [Base de Datos MongoDB](#base-de-datos-mongodb)
12. [Monitoreo y Debugging](#monitoreo-y-debugging)

---

## 🏗️ Arquitectura General

El sistema de trading en vivo de RabbitHole es una plataforma automatizada para operar futuros en tiempo real con dos estrategias principales y múltiples proveedores de datos.

### Componentes Principales

```
┌─────────────────────────────────────────────────────────────┐
│                    SISTEMA DE TRADING EN VIVO                │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌──────────────┐        ┌──────────────┐                  │
│  │  ZenFlow     │        │   RenFlow    │                  │
│  │  Live        │        │    Live      │                  │
│  └──────┬───────┘        └──────┬───────┘                  │
│         │                        │                           │
│         └────────┬───────────────┘                          │
│                  ▼                                           │
│        ┌─────────────────┐                                  │
│        │  Trade Manager  │                                  │
│        └────────┬────────┘                                  │
│                 │                                            │
│     ┌───────────┴────────────┐                             │
│     ▼                        ▼                              │
│ ┌─────────┐           ┌─────────────┐                      │
│ │Tradovate│           │  SimBroker  │                      │
│ │   API   │           │ (Simulación)│                      │
│ └─────────┘           └─────────────┘                      │
│                                                              │
│  ┌──────────────────────────────────────┐                  │
│  │       Proveedores de Datos           │                  │
│  ├──────────┬───────────┬───────────────┤                  │
│  │ Polygon  │  BarChart │  RabbitHole   │                  │
│  │WebSocket │  OpenFeed │   Data Feed   │                  │
│  └──────────┴───────────┴───────────────┘                  │
│                                                              │
│  ┌──────────────────────────────────────┐                  │
│  │           MongoDB                     │                  │
│  │  (Trades, Candles, Configuración)    │                  │
│  └──────────────────────────────────────┘                  │
└─────────────────────────────────────────────────────────────┘
```

### Archivos Principales

| Archivo | Descripción |
|---------|-------------|
| `liveTrader/zenFlowLive.js` | Estrategia ZenFlow con EMA/RSI |
| `liveTrader/renFlowLive.js` | Estrategia RenFlow con Renko/CVD |
| `liveTrader/simBroker.js` | Broker simulado para testing |
| `liveTrader/tradeModel.js` | Modelo MongoDB para trades |
| `src/tradovateAPI.js` | API de Tradovate para trading real |
| `src/cvdReversalModule.js` | Módulo CVD para análisis de volumen |

---

## 📊 Flujo de Datos en Tiempo Real

### Proceso de Inicialización

```javascript
1. Cargar Configuración
   ├── Variables de entorno (.env)
   ├── Archivo de configuración (live-config.json)
   └── Valores por defecto en código

2. Conectar a MongoDB
   └── mongodb://localhost:27017/rabbitHoleDB

3. Verificar Posiciones Existentes
   ├── Si hay posiciones abiertas → Cerrarlas
   └── Limpiar estado para inicio limpio

4. Seed de Datos Históricos
   ├── Fetch últimos N candles
   ├── Calcular indicadores iniciales (EMA, RSI, ATR)
   └── Preparar buffers de agregación

5. Conectar a Proveedor de Datos
   ├── Polygon: WebSocket wss://socket.polygon.io/futures
   ├── BarChart: OpenFeed SDK
   └── RabbitHole: Custom feed

6. Iniciar Loop de Trading
   └── Procesar cada tick/candle en tiempo real
```

### Flujo de Procesamiento de Datos

```
Mercado (Tick/Candle)
        ↓
WebSocket/Feed Reception
        ↓
onCandleUpdate() / onTickUpdate()
        ↓
Aggregación de Timeframe (si > 1m)
        ↓
Actualización de Indicadores
        ↓
Evaluación de Señales
        ↓
¿Señal de Trading?
   Sí ↓         No → Esperar siguiente dato
Ejecución de Orden
        ↓
Actualización MongoDB
        ↓
Gestión de Posición
```

---

## 📈 ZenFlow Live - Trading con EMA/RSI

### Configuración de la Estrategia

```javascript
const CONFIG = {
  // Símbolo y timeframe
  symbol: "NQU5",              // Contrato de futuros
  timeSpan: "1m",               // Opciones: 1m, 5m, 10m, 15m, 30m, 1h
  
  // Indicadores EMA
  fastLength: 7,                // Período EMA rápida
  slowLength: 25,               // Período EMA lenta
  
  // Indicadores RSI
  rsiLength: 24,                // Período de cálculo RSI
  rsiOverbought: 50,            // Umbral sobrecompra
  rsiOversold: 30,              // Umbral sobreventa
  
  // Gestión de riesgo
  stopLossPoints: 50,           // Stop loss en puntos
  trailActivatePoints: 55,      // Activación trailing stop
  trailingStopPercent: 5,       // Porcentaje trailing
  
  // Filtros
  useVolumeMin: true,           // Filtro de volumen mínimo
  volumeMin: 500,               // Volumen mínimo requerido
  
  // Modo de ejecución
  tradovateAPI: true,           // true = real, false = simulación
};
```

### Lógica de Señales

#### Señal LONG (Compra)
```javascript
if (prevFastEMA <= prevSlowEMA && currentFastEMA > currentSlowEMA) {
  // Cruce alcista de EMAs
  if (currentRSI < CONFIG.rsiOversold) {
    // RSI en sobreventa - SEÑAL CONFIRMADA
    if (!position) {
      openPosition("long", candle);
    }
  }
}
```

#### Señal SHORT (Venta)
```javascript
if (prevFastEMA >= prevSlowEMA && currentFastEMA < currentSlowEMA) {
  // Cruce bajista de EMAs
  if (currentRSI > CONFIG.rsiOverbought) {
    // RSI en sobrecompra - SEÑAL CONFIRMADA
    if (!position) {
      openPosition("short", candle);
    }
  }
}
```

### Agregación de Timeframes

Para timeframes superiores a 1 minuto, el sistema agrega candles:

```javascript
// Ejemplo para 5m
minuteCandleBuffer = []; // Buffer de candles de 1m

function aggregateCandles(minuteCandles) {
  return {
    time: minuteCandles[0].time,
    open: minuteCandles[0].open,
    high: Math.max(...minuteCandles.map(c => c.high)),
    low: Math.min(...minuteCandles.map(c => c.low)),
    close: minuteCandles[minuteCandles.length - 1].close,
    volume: minuteCandles.reduce((sum, c) => sum + c.volume, 0)
  };
}
```

### Gestión de Stops

#### Stop Loss Fijo
```javascript
async function manageLongStops(pos, candle) {
  if (candle.low <= pos.stopLoss) {
    await closePosition(pos, candle.close, "stop-loss");
    return true;
  }
}
```

#### Trailing Stop Dinámico
```javascript
// Se activa cuando ganancia >= trailActivatePoints
if (!pos.trailActive && gain >= CONFIG.trailActivatePoints) {
  pos.trailActive = true;
  
  // Actualizar trailing stop
  const giveback = gain * (CONFIG.trailingStopPercent / 100);
  const newTrail = candle.close - giveback;
  
  if (newTrail > pos.trailingStop) {
    pos.trailingStop = newTrail;
  }
}
```

---

## 🎯 RenFlow Live - Trading con Renko/CVD

### Configuración de la Estrategia

```javascript
const CONFIG = {
  // Símbolo y timeframe base
  symbol: "NQU5",
  timeSpan: 1,                  // Candles de 1 minuto para construir Renko
  
  // Configuración Renko
  atrPeriod: 6,                 // Período ATR para calcular box size
  boxSizeMultiplier: 0.25,      // Multiplicador ATR para tamaño de caja
  minSameDirection: 1,          // Bloques mínimos misma dirección para entrada
  minReversalBlocks: 1,         // Bloques para señal de reversión
  
  // Tamaño de posición
  tradeOnVolume: 2,             // Número fijo de contratos
  
  // Filtros
  useVolumeMin: true,
  volumeMin: 25,
  
  // CVD (Cumulative Volume Delta)
  useCVDConfirmation: true,     // Usar confirmación CVD
  cvdVolumeEMAPeriod: 20,       // Período EMA para volumen
  cvdThresholdCalibrationTime: 2, // Minutos para calibrar threshold
  
  // Debug
  debugMode: true,              // Logs detallados
  tickDebug: false,             // Log cada tick
};
```

### Construcción de Bloques Renko

```javascript
function updateRenkoBlocks(candle) {
  const atr = calculateATR(historicalCandles, CONFIG.atrPeriod);
  const boxSize = atr * CONFIG.boxSizeMultiplier;
  
  // Precio actual vs último bloque
  const priceMove = candle.close - currentBlockPrice;
  
  if (Math.abs(priceMove) >= boxSize) {
    const numBlocks = Math.floor(Math.abs(priceMove) / boxSize);
    const direction = priceMove > 0 ? "up" : "down";
    
    for (let i = 0; i < numBlocks; i++) {
      const newBlock = {
        direction,
        open: currentBlockPrice,
        close: currentBlockPrice + (boxSize * (direction === "up" ? 1 : -1)),
        time: candle.time,
        volume: candle.volume
      };
      
      renkoBlocks.push(newBlock);
      currentBlockPrice = newBlock.close;
      
      // Evaluar señal con nuevo bloque
      evaluateRenkoSignal(newBlock);
    }
  }
}
```

### Señales de Trading con Renko

#### Entrada en Posición
```javascript
function evaluateRenkoSignal(newBlock) {
  // Contar bloques consecutivos en misma dirección
  let sameDirectionCount = 1;
  
  for (let i = renkoBlocks.length - 2; i >= 0; i--) {
    if (renkoBlocks[i].direction === newBlock.direction) {
      sameDirectionCount++;
    } else {
      break;
    }
  }
  
  // Señal de entrada
  if (sameDirectionCount >= CONFIG.minSameDirection && !position) {
    if (CONFIG.useCVDConfirmation) {
      // Verificar confirmación CVD
      const cvdSignal = cvdModule.checkSignal(newBlock.direction);
      if (cvdSignal.confirmed) {
        openPosition(newBlock.direction === "up" ? "long" : "short");
      }
    } else {
      openPosition(newBlock.direction === "up" ? "long" : "short");
    }
  }
}
```

#### Salida por Reversión
```javascript
function checkReversalExit(newBlock) {
  if (!position) return;
  
  // Verificar si hay reversión
  if (newBlock.direction !== position.side) {
    reversalCount++;
    
    if (reversalCount >= CONFIG.minReversalBlocks) {
      // Salir por reversión de Renko
      closePosition(position, newBlock.close, "renko-reversal");
      reversalCount = 0;
    }
  } else {
    reversalCount = 0; // Reset si continúa en dirección de posición
  }
}
```

### Módulo CVD (Cumulative Volume Delta)

```javascript
// Inicialización del módulo CVD
cvdModule = new CVDReversalModule({
  shortTermWindow: 10,         // Ventana corto plazo
  longTermWindow: 30,          // Ventana largo plazo
  volumeEMAPeriod: CONFIG.cvdVolumeEMAPeriod,
  dynamicThreshold: true,      // Threshold adaptativo
  calibrationPeriod: CONFIG.cvdThresholdCalibrationTime * 60, // En segundos
});

// Procesamiento de tick con CVD
function onTickUpdate(tick) {
  if (CONFIG.useCVDConfirmation) {
    // Actualizar CVD con cada tick
    const delta = tick.askVolume - tick.bidVolume;
    cvdModule.update(delta, tick.volume);
    
    // Verificar señal de reversión CVD
    if (position) {
      const reversal = cvdModule.checkReversal(position.side);
      if (reversal.shouldExit) {
        closePosition(position, tick.price, "cvd-reversal");
      }
    }
  }
}
```

---

## 💼 Integración con Tradovate

### Configuración de API

```javascript
// src/tradovateAPI.js
const BASE_URL = "https://demo.tradovateapi.com/v1"; // Demo
// const BASE_URL = "https://live.tradovateapi.com/v1"; // Producción

const AUTH = {
  name: process.env.TRADOVATE_USERNAME,
  password: process.env.TRADOVATE_PASSWORD,
  appId: process.env.TRADOVATE_APP_ID,
  appVersion: "1.0",
  cid: process.env.TRADOVATE_CID,
  secret: process.env.TRADOVATE_SECRET,
};
```

### Autenticación y Token Management

```javascript
async function _getAccessToken() {
  const res = await fetch(`${BASE_URL}/auth/accesstokenrequest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(AUTH)
  });
  
  const json = await res.json();
  if (!json.accessToken) throw new Error("Auth failed");
  
  gToken = json.accessToken;
  return gToken;
}

// Auto-renovación en requests
async function _fetch(url, options = {}) {
  if (!gToken) await _getAccessToken();
  
  let res = await fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${gToken}`
    }
  });
  
  // Si token expirado, renovar y reintentar
  if (res.status === 401) {
    await _getAccessToken();
    res = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        Authorization: `Bearer ${gToken}`
      }
    });
  }
  
  return res;
}
```

### Funciones de Trading

#### Abrir Posición
```javascript
async function handleOpenOrder({
  symbol,
  side,
  entryPrice,
  config = {},
  recentVolume
}) {
  const action = side === "long" ? "Buy" : "Sell";
  
  // Calcular tamaño de posición
  const qty = await _determineOrderSize({
    symbol,
    recentVolume,
    entryPrice,
    volumeConstraintFactor: config.volumeConstraintFactor || 0.05,
    allocationPercent: config.allocationPercent || 1
  });
  
  // Colocar orden
  const orderId = await _placeOrder(symbol, qty, action, "Market");
  
  // Esperar fill
  const timeLimit = 60000; // 60 segundos
  const start = Date.now();
  
  while (Date.now() - start < timeLimit) {
    const { filled, avgFillPrice } = await _orderFillInfo(orderId);
    
    if (filled >= qty * 0.5) { // Al menos 50% filled
      return {
        status: "filled",
        orderId,
        finalEntryPrice: avgFillPrice,
        totalShares: filled
      };
    }
    
    await _sleep(500);
  }
  
  // Cancelar si no se llena
  await _cancelOrder(orderId);
  return { status: "cancelledOrder" };
}
```

#### Cerrar Posición
```javascript
async function handleCloseOrder({
  symbol,
  side,
  totalQty,
  entryPrice
}) {
  const action = side === "long" ? "Sell" : "Buy";
  
  // Colocar orden de cierre
  const orderId = await _placeOrder(symbol, totalQty, action, "Market");
  
  // Esperar fill completo
  const timeLimit = 30000; // 30 segundos
  const start = Date.now();
  
  while (Date.now() - start < timeLimit) {
    const { filled, avgFillPrice } = await _orderFillInfo(orderId);
    
    if (filled >= totalQty) {
      // Calcular P&L
      const netProfit = side === "long" 
        ? (avgFillPrice - entryPrice) * filled
        : (entryPrice - avgFillPrice) * filled;
      
      return {
        actualExitPrice: avgFillPrice,
        netProfit,
        exitTime: new Date()
      };
    }
    
    await _sleep(500);
  }
  
  throw new Error("Close order timeout");
}
```

#### Verificar Posiciones Abiertas
```javascript
async function checkOpenPositions(symbol) {
  await _ensureAccount();
  
  const res = await _fetch(`${BASE_URL}/position/list`, {
    method: "GET"
  });
  
  const positions = await res.json();
  
  // Filtrar por símbolo y cuenta
  const myPositions = positions.filter(p => 
    p.accountId === gAccountId && 
    p.contractInfo?.name === symbol &&
    p.netPos !== 0
  );
  
  return myPositions.map(p => ({
    symbol: p.contractInfo.name,
    side: p.netPos > 0 ? "long" : "short",
    quantity: Math.abs(p.netPos),
    avgPrice: p.netPrice,
    timestamp: p.timestamp
  }));
}
```

### Cálculo de Tamaño de Posición

```javascript
async function _determineOrderSize({
  symbol,
  recentVolume,
  entryPrice,
  volumeConstraintFactor = 0.02,
  allocationPercent = 1
}) {
  // Obtener margen requerido
  const contract = await _findContract(symbol);
  const marginPerContract = await _getInitialMargin(contract);
  
  // Obtener capital disponible
  const cashAvailable = await _getCashAvailable();
  const allocated = cashAvailable * allocationPercent;
  
  // Calcular contratos por margen
  let qtyByMargin = Math.floor(allocated / marginPerContract);
  
  // Aplicar restricción de volumen
  const qtyByVolume = Math.floor(recentVolume * volumeConstraintFactor);
  
  // Tomar el mínimo
  const finalQty = Math.min(qtyByMargin, qtyByVolume);
  
  return Math.max(1, finalQty); // Mínimo 1 contrato
}
```

---

## 🎮 Sistema de Simulación

### SimBroker - Broker Simulado

```javascript
// liveTrader/simBroker.js
const simBroker = {
  positions: [],
  orders: [],
  nextOrderId: 1000,
  
  // Obtener valor por punto del contrato
  getValuePerPoint: async (symbol) => {
    const valueMap = {
      'NQ': 20,    // E-mini NASDAQ
      'ES': 50,    // E-mini S&P 500
      'YM': 5,     // E-mini Dow
      'RTY': 50,   // E-mini Russell
      'CL': 1000,  // Crude Oil
      'GC': 100,   // Gold
    };
    
    const prefix = symbol.substring(0, 2);
    return valueMap[prefix] || 1;
  },
  
  // Simular apertura de posición
  simulateBrokerOpen: (side, quantity, price) => {
    const orderId = `SIM-${simBroker.nextOrderId++}`;
    
    const position = {
      orderId,
      side,
      quantity,
      entryPrice: price,
      entryTime: new Date(),
      status: 'open'
    };
    
    simBroker.positions.push(position);
    
    console.log(`[SIM] Opened ${side} position @${price} qty=${quantity}`);
    
    return {
      orderId,
      entryPrice: price,
      quantity
    };
  },
  
  // Simular cierre de posición
  simulateBrokerClose: (orderId, side, price, quantity) => {
    const position = simBroker.positions.find(p => p.orderId === orderId);
    
    if (!position) {
      throw new Error(`Position ${orderId} not found`);
    }
    
    position.exitPrice = price;
    position.exitTime = new Date();
    position.status = 'closed';
    
    const pnl = side === 'long' 
      ? (price - position.entryPrice) * quantity
      : (position.entryPrice - price) * quantity;
    
    console.log(`[SIM] Closed ${side} @${price} P/L=${pnl.toFixed(2)}`);
    
    return {
      exitPrice: price,
      exitTime: position.exitTime,
      pnl
    };
  },
  
  // Obtener posiciones abiertas
  getOpenPositions: () => {
    return simBroker.positions.filter(p => p.status === 'open');
  },
  
  // Reset simulación
  reset: () => {
    simBroker.positions = [];
    simBroker.orders = [];
    simBroker.nextOrderId = 1000;
  }
};
```

### Activación Modo Simulación

```javascript
// En CONFIG de estrategias
const CONFIG = {
  // ...otros parámetros
  tradovateAPI: false,  // false = simulación, true = real
};

// O vía variable de entorno
// .env
TRADING_MODE=sim  // Activa simulación
TRADING_MODE=live // Activa trading real
```

### Uso en Estrategias

```javascript
// Ejemplo en zenFlowLive.js
async function openPosition(side, candle) {
  let orderId, entryPrice, quantity;
  
  if (CONFIG.tradovateAPI) {
    // Trading REAL con Tradovate
    const res = await handleOpenOrder({
      symbol: CONFIG.symbol,
      side,
      entryPrice: candle.close,
      config: { volumeConstraintFactor: 0.05 }
    });
    orderId = res.orderId;
    entryPrice = res.finalEntryPrice;
    quantity = res.totalShares;
  } else {
    // Trading SIMULADO
    const sim = simBroker.simulateBrokerOpen(
      side,
      1, // 1 contrato fijo en simulación
      candle.close
    );
    orderId = sim.orderId;
    entryPrice = sim.entryPrice;
    quantity = sim.quantity;
  }
  
  // Guardar en MongoDB (igual para real y simulado)
  const trade = new Trade({
    orderId,
    status: 'open',
    side,
    entryPrice,
    quantity,
    symbol: CONFIG.symbol,
    strategy: 'ZenLive',
    isSimulated: !CONFIG.tradovateAPI
  });
  
  await trade.save();
}
```

---

## 📡 Proveedores de Datos

### 1. Polygon.io WebSocket

```javascript
// Conexión para ZenFlow/RenFlow
async function connectToPolygonFutures(symbols, onData, onError) {
  const { connectToPolygonFutures } = require("../dataProvider/polygonData");
  
  const client = await connectToPolygonFutures(
    [CONFIG.symbol],
    (type, data) => {
      if (type === "candle") {
        onCandleUpdate({
          time: data.time,
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
          volume: data.volume
        });
      }
    },
    onError
  );
  
  return client;
}
```

### 2. BarChart OpenFeed

```javascript
// Conexión vía OpenFeed SDK
async function connectToOpenFeed(symbol, callback) {
  const { connectToOpenFeed } = require("../src/localCandles/tickDataLiveTrader");
  
  await connectToOpenFeed(symbol, (candle) => {
    // Candle de 1 minuto desde OpenFeed
    callback({
      time: candle.timestamp,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume
    });
  });
}
```

### 3. RabbitHole Data Feed

```javascript
// Feed personalizado de RabbitHole
function connectToRabbitHole(callback, symbol, type) {
  const { connectToRabbitHole } = require("../dataProvider/rabbitHoleData");
  
  // type = "candles" o "ticks"
  connectToRabbitHole((data) => {
    if (type === "candles") {
      callback({
        time: data.time,
        open: data.open,
        high: data.high,
        low: data.low,
        close: data.close,
        volume: data.volume
      });
    } else if (type === "ticks") {
      callback({
        price: data.price,
        volume: data.volume,
        askVolume: data.askVolume,
        bidVolume: data.bidVolume,
        timestamp: data.timestamp
      });
    }
  }, symbol, type);
}
```

### Selección de Proveedor

```javascript
// En estrategias live
async function connectToDataProvider() {
  console.log(`Connecting to ${CONFIG.dataProvider}...`);
  
  switch (CONFIG.dataProvider) {
    case "polygon":
      await connectToPolygonFutures();
      break;
      
    case "barChart":
      await connectToOpenFeed();
      break;
      
    case "rabbitHole":
    default:
      connectToRabbitHole();
      break;
  }
}
```

---

## 📊 Gestión de Posiciones

### Estados de una Posición

```javascript
const POSITION_STATES = {
  OPEN: "open",       // Posición activa
  CLOSED: "closed",   // Posición cerrada
  PENDING: "pending"  // Orden pendiente (no usado actualmente)
};
```

### Estructura de Posición

```javascript
position = {
  // Identificación
  _id: ObjectId,           // MongoDB ID
  orderId: String,         // ID de orden (real o simulado)
  
  // Estado
  status: String,          // "open" o "closed"
  
  // Entrada
  side: String,            // "long" o "short"
  entryTime: Date,
  entryPrice: Number,
  quantity: Number,
  
  // Salida
  exitTime: Date,
  exitPrice: Number,
  closeReason: String,     // "stop-loss", "trailing-stop", "signal", etc.
  
  // Risk Management
  stopLoss: Number,        // Precio de stop loss
  trailingStop: Number,    // Precio de trailing stop
  trailActive: Boolean,    // Si trailing está activo
  peakGain: Number,        // Máxima ganancia alcanzada
  
  // P&L
  profitLoss: Number,      // Ganancia/pérdida en dólares
  
  // Metadata
  symbol: String,          // Símbolo operado
  valuePerPoint: Number,   // Valor por punto del contrato
  strategy: String,        // "ZenLive" o "RenLive"
  isSimulated: Boolean     // Si fue simulado o real
};
```

### Tipos de Cierre

```javascript
const CLOSE_REASONS = {
  STOP_LOSS: "stop-loss",           // Stop loss alcanzado
  TRAILING_STOP: "trailing-stop",   // Trailing stop alcanzado
  SIGNAL: "signal",                 // Nueva señal opuesta
  RENKO_REVERSAL: "renko-reversal", // Reversión de bloques Renko
  CVD_REVERSAL: "cvd-reversal",     // Señal CVD de reversión
  MANUAL: "manual",                 // Cierre manual
  END_OF_DAY: "eod",               // Cierre fin del día
  ERROR: "error"                    // Error o emergencia
};
```

### Gestión de Stop Loss

```javascript
// Stop Loss para LONG
async function manageLongStops(pos, candle) {
  // No aplicar stops en la misma vela de entrada
  if (pos.entryTime.getTime() === candle.timestamp) return false;
  
  // Verificar stop loss fijo
  if (candle.low <= pos.stopLoss) {
    await closePosition(pos, candle.close, candle.time, "stop-loss");
    return true;
  }
  
  // Calcular ganancia actual
  const gain = candle.close - pos.entryPrice;
  
  // Actualizar peak gain
  if (gain > pos.peakGain) {
    pos.peakGain = gain;
  }
  
  // Activar trailing stop si se alcanza el umbral
  if (!pos.trailActive && pos.peakGain >= CONFIG.trailActivatePoints) {
    pos.trailActive = true;
    console.log(`Trailing stop activated for LONG position`);
  }
  
  // Gestionar trailing stop
  if (pos.trailActive && gain > 0) {
    const giveback = gain * (CONFIG.trailingStopPercent / 100);
    const newTrail = candle.close - giveback;
    
    // Solo actualizar si mejora
    if (newTrail > pos.trailingStop) {
      pos.trailingStop = newTrail;
      await Trade.updateOne(
        { _id: pos._id },
        { $set: { trailingStop: newTrail } }
      );
    }
  }
  
  // Verificar trailing stop hit
  if (pos.trailActive && candle.low <= pos.trailingStop) {
    await closePosition(pos, candle.close, candle.time, "trailing-stop");
    return true;
  }
  
  return false;
}

// Stop Loss para SHORT (similar pero invertido)
async function manageShortStops(pos, candle) {
  if (pos.entryTime.getTime() === candle.timestamp) return false;
  
  if (candle.high >= pos.stopLoss) {
    await closePosition(pos, candle.close, candle.time, "stop-loss");
    return true;
  }
  
  const gain = pos.entryPrice - candle.close;
  // ... resto de lógica similar pero invertida
}
```

### Cierre de Posiciones

```javascript
async function closePosition(pos, closePrice, time, reason = "stop") {
  if (!pos || pos.status === "closed") return;
  
  // Prevenir cierres múltiples
  if (pendingExit) return;
  pendingExit = true;
  
  let exitPrice, exitTime;
  
  try {
    if (CONFIG.tradovateAPI) {
      // Cierre REAL
      const res = await handleCloseOrder({
        symbol: CONFIG.symbol,
        side: pos.side,
        totalQty: pos.quantity,
        entryPrice: pos.entryPrice
      });
      exitPrice = res.actualExitPrice;
      exitTime = res.exitTime;
    } else {
      // Cierre SIMULADO
      const sim = simBroker.simulateBrokerClose(
        pos.orderId,
        pos.side,
        closePrice,
        pos.quantity
      );
      exitPrice = sim.exitPrice;
      exitTime = sim.exitTime;
    }
    
    // Calcular P&L
    const points = pos.side === "long"
      ? exitPrice - pos.entryPrice
      : pos.entryPrice - exitPrice;
    
    const pnl = points * pos.quantity * valuePerPoint;
    
    // Actualizar en MongoDB
    await Trade.updateOne(
      { _id: pos._id },
      {
        $set: {
          status: "closed",
          exitPrice,
          exitTime,
          profitLoss: pnl,
          closeReason: reason
        }
      }
    );
    
    // Actualizar estado local
    pos.status = "closed";
    position = null;
    
    console.log(`[${time}] CLOSED ${pos.side} @${exitPrice} P/L=$${pnl.toFixed(2)} (${reason})`);
    
  } finally {
    pendingExit = false;
  }
}
```

---

## ⚙️ Configuración del Sistema

### Variables de Entorno (.env)

```bash
# === CREDENCIALES TRADOVATE ===
TRADOVATE_USERNAME=your_username
TRADOVATE_PASSWORD=your_password
TRADOVATE_APP_ID=your_app_id
TRADOVATE_CID=5185
TRADOVATE_SECRET=your_secret

# === API KEYS PROVEEDORES ===
POLYGON_API_KEY=WIgK9QspMjvuFCtUHkLuVur58GSdJzg1
BARCHART_API_KEY=your_barchart_key

# === CONFIGURACIÓN TRADING ===
TRADING_SYMBOL=NQU5              # Símbolo a operar
TRADING_TIMESPAN=1m               # Timeframe: 1m, 5m, 10m, 15m, 30m, 1h
DATA_PROVIDER=polygon             # polygon | barChart | rabbitHole
TRADING_MODE=sim                  # sim | live

# === MONGODB ===
MONGODB_URI=mongodb://localhost:27017/rabbitHoleDB

# === SISTEMA ===
NODE_ENV=development
DEBUG=true
```

### Archivo de Configuración (live-config.json)

```json
{
  "symbol": "NQU5",
  "dataProvider": "polygon",
  
  "zenFlow": {
    "fastLength": 7,
    "slowLength": 25,
    "rsiLength": 24,
    "rsiOverbought": 50,
    "rsiOversold": 30,
    "stopLossPoints": 50,
    "trailActivatePoints": 55,
    "trailingStopPercent": 5,
    "useVolumeMin": true,
    "volumeMin": 500
  },
  
  "renFlow": {
    "atrPeriod": 6,
    "boxSizeMultiplier": 0.25,
    "minSameDirection": 1,
    "minReversalBlocks": 1,
    "tradeOnVolume": 2,
    "useCVDConfirmation": true,
    "cvdVolumeEMAPeriod": 20
  },
  
  "general": {
    "tradovateAPI": false,
    "debugMode": true,
    "autoReconnect": true,
    "reconnectDelay": 5000
  }
}
```

### Carga de Configuración

```javascript
function loadConfig() {
  const fs = require("fs");
  const path = require("path");
  
  // 1. Valores por defecto
  const defaultConfig = {
    symbol: "NQU5",
    dataProvider: "rabbitHole",
    // ... más defaults
  };
  
  // 2. Cargar desde archivo si existe
  try {
    const configPath = path.join(__dirname, "live-config.json");
    if (fs.existsSync(configPath)) {
      const fileConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
      Object.assign(defaultConfig, fileConfig);
    }
  } catch (error) {
    console.log("Using default config");
  }
  
  // 3. Override con variables de entorno
  if (process.env.TRADING_SYMBOL) {
    defaultConfig.symbol = process.env.TRADING_SYMBOL;
  }
  if (process.env.DATA_PROVIDER) {
    defaultConfig.dataProvider = process.env.DATA_PROVIDER;
  }
  if (process.env.TRADING_MODE) {
    defaultConfig.tradovateAPI = process.env.TRADING_MODE === "live";
  }
  
  return defaultConfig;
}
```

---

## 🚀 Proceso de Inicio

### Inicio Manual

```bash
# 1. Asegurar que MongoDB está corriendo
mongod --dbpath ~/data/db

# 2. Configurar variables de entorno
export TRADING_MODE=sim
export TRADING_SYMBOL=NQU5
export DATA_PROVIDER=polygon

# 3. Iniciar estrategia
node liveTrader/zenFlowLive.js   # Para ZenFlow
# o
node liveTrader/renFlowLive.js   # Para RenFlow
```

### Inicio con PM2 (Producción)

```bash
# Instalar PM2
npm install -g pm2

# Crear ecosystem file
pm2 init

# Configurar ecosystem.config.js
module.exports = {
  apps: [{
    name: 'zenflow-live',
    script: './liveTrader/zenFlowLive.js',
    env: {
      TRADING_MODE: 'live',
      TRADING_SYMBOL: 'NQU5',
      DATA_PROVIDER: 'polygon'
    },
    error_file: './logs/zenflow-error.log',
    out_file: './logs/zenflow-out.log',
    time: true,
    restart_delay: 5000,
    max_restarts: 10
  }]
};

# Iniciar con PM2
pm2 start ecosystem.config.js

# Monitorear
pm2 monit

# Ver logs
pm2 logs zenflow-live
```

### Secuencia de Inicialización Detallada

```javascript
async function main() {
  try {
    console.log("=== INITIALIZING LIVE TRADING SYSTEM ===");
    
    // 1. Cargar configuración
    console.log("1. Loading configuration...");
    CONFIG = loadConfig();
    console.log(`   Symbol: ${CONFIG.symbol}`);
    console.log(`   Provider: ${CONFIG.dataProvider}`);
    console.log(`   Mode: ${CONFIG.tradovateAPI ? "LIVE" : "SIMULATION"}`);
    
    // 2. Conectar MongoDB
    console.log("2. Connecting to MongoDB...");
    await connectToMongo();
    console.log("   ✓ Connected to rabbitHoleDB");
    
    // 3. Verificar posiciones existentes
    console.log("3. Checking for open positions...");
    if (CONFIG.tradovateAPI) {
      const openPos = await checkOpenPositions(CONFIG.symbol);
      if (openPos.length > 0) {
        console.log(`   Found ${openPos.length} open positions`);
        console.log("   Closing all positions before starting...");
        await closeAllPositions(openPos);
      }
    }
    console.log("   ✓ No open positions");
    
    // 4. Obtener valor por punto
    console.log("4. Getting contract specifications...");
    if (CONFIG.tradovateAPI) {
      valuePerPoint = await getValuePerPoint(CONFIG.symbol);
    } else {
      valuePerPoint = await simBroker.getValuePerPoint(CONFIG.symbol);
    }
    console.log(`   Value per point: $${valuePerPoint}`);
    
    // 5. Seed datos históricos
    console.log("5. Fetching historical data for indicators...");
    await seedHistoricalCandles();
    console.log(`   ✓ Loaded ${historicalCandles.length} candles`);
    
    // 6. Calcular indicadores iniciales
    console.log("6. Calculating initial indicators...");
    calculateInitialIndicators();
    console.log("   ✓ Indicators ready");
    
    // 7. Conectar a feed de datos
    console.log("7. Connecting to data provider...");
    await connectToDataProvider();
    console.log("   ✓ Connected to " + CONFIG.dataProvider);
    
    // 8. Sistema listo
    console.log("\n=== LIVE TRADING SYSTEM READY ===");
    console.log(`Strategy: ${CONFIG.strategy || "ZenFlow"}`);
    console.log(`Listening for ${CONFIG.symbol} updates...`);
    console.log("Press Ctrl+C to stop\n");
    
  } catch (error) {
    console.error("INITIALIZATION ERROR:", error);
    process.exit(1);
  }
}

// Manejo de cierre graceful
process.on("SIGINT", async () => {
  console.log("\n=== SHUTTING DOWN ===");
  
  // Cerrar posiciones si hay
  if (position) {
    console.log("Closing open position...");
    await closePosition(position, lastPrice, new Date(), "manual");
  }
  
  // Desconectar
  await mongoose.connection.close();
  console.log("Disconnected from MongoDB");
  
  process.exit(0);
});

// Iniciar
main().catch(console.error);
```

---

## 💾 Base de Datos MongoDB

### Conexión

```javascript
const mongoose = require("mongoose");

async function connectToMongo() {
  try {
    await mongoose.connect("mongodb://localhost:27017/rabbitHoleDB", {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    console.log("Connected to MongoDB: rabbitHoleDB");
  } catch (err) {
    console.error("MongoDB connection error:", err);
    throw err;
  }
}
```

### Modelo de Trade

```javascript
// liveTrader/tradeModel.js
const mongoose = require("mongoose");

const tradeSchema = new mongoose.Schema({
  // Identificación
  orderId: { type: String, required: true, unique: true },
  symbol: { type: String, required: true },
  strategy: { type: String, required: true }, // "ZenLive" o "RenLive"
  
  // Estado
  status: { 
    type: String, 
    enum: ["open", "closed", "pending"],
    default: "open"
  },
  
  // Entrada
  side: { 
    type: String, 
    enum: ["long", "short"],
    required: true 
  },
  entryTime: { type: Date, required: true },
  entryPrice: { type: Number, required: true },
  quantity: { type: Number, required: true },
  
  // Risk Management
  stopLoss: { type: Number },
  trailingStop: { type: Number },
  
  // Salida
  exitTime: { type: Date },
  exitPrice: { type: Number },
  closeReason: { type: String },
  
  // Performance
  profitLoss: { type: Number },
  percentGain: { type: Number },
  
  // Metadata
  valuePerPoint: { type: Number, default: 1 },
  isSimulated: { type: Boolean, default: false },
  notes: { type: String },
  
  // Indicadores en momento de entrada
  indicators: {
    fastEMA: Number,
    slowEMA: Number,
    rsi: Number,
    atr: Number,
    volume: Number
  }
}, {
  timestamps: true // Agrega createdAt y updatedAt automáticamente
});

// Índices para queries eficientes
tradeSchema.index({ symbol: 1, status: 1 });
tradeSchema.index({ strategy: 1, entryTime: -1 });
tradeSchema.index({ orderId: 1 });

// Métodos del modelo
tradeSchema.methods.calculatePnL = function() {
  if (this.status !== "closed") return 0;
  
  const points = this.side === "long"
    ? this.exitPrice - this.entryPrice
    : this.entryPrice - this.exitPrice;
  
  return points * this.quantity * this.valuePerPoint;
};

tradeSchema.methods.getDuration = function() {
  if (!this.exitTime) return null;
  return (this.exitTime - this.entryTime) / 1000 / 60; // En minutos
};

const Trade = mongoose.model("Trade", tradeSchema);

module.exports = { Trade };
```

### Queries Comunes

```javascript
// Obtener trades del día
async function getTodayTrades() {
  const startOfDay = moment().startOf("day").toDate();
  
  return await Trade.find({
    entryTime: { $gte: startOfDay }
  }).sort({ entryTime: -1 });
}

// Calcular P&L total
async function calculateTotalPnL(strategy, dateRange) {
  const result = await Trade.aggregate([
    {
      $match: {
        strategy,
        status: "closed",
        exitTime: {
          $gte: dateRange.start,
          $lte: dateRange.end
        }
      }
    },
    {
      $group: {
        _id: null,
        totalPnL: { $sum: "$profitLoss" },
        totalTrades: { $sum: 1 },
        winners: {
          $sum: { $cond: [{ $gt: ["$profitLoss", 0] }, 1, 0] }
        },
        losers: {
          $sum: { $cond: [{ $lt: ["$profitLoss", 0] }, 1, 0] }
        }
      }
    }
  ]);
  
  return result[0] || { totalPnL: 0, totalTrades: 0, winners: 0, losers: 0 };
}

// Obtener mejor y peor trade
async function getBestWorstTrades(limit = 5) {
  const best = await Trade.find({ status: "closed" })
    .sort({ profitLoss: -1 })
    .limit(limit);
  
  const worst = await Trade.find({ status: "closed" })
    .sort({ profitLoss: 1 })
    .limit(limit);
  
  return { best, worst };
}
```

### Mantenimiento de Base de Datos

```javascript
// Limpiar trades antiguos
async function cleanOldTrades(daysToKeep = 30) {
  const cutoffDate = moment().subtract(daysToKeep, "days").toDate();
  
  const result = await Trade.deleteMany({
    status: "closed",
    exitTime: { $lt: cutoffDate }
  });
  
  console.log(`Deleted ${result.deletedCount} old trades`);
}

// Backup de trades
async function backupTrades() {
  const trades = await Trade.find({});
  const backup = {
    timestamp: new Date(),
    count: trades.length,
    trades: trades
  };
  
  const fs = require("fs");
  const filename = `backup_trades_${moment().format("YYYY-MM-DD")}.json`;
  
  fs.writeFileSync(filename, JSON.stringify(backup, null, 2));
  console.log(`Backed up ${trades.length} trades to ${filename}`);
}
```

---

## 🔍 Monitoreo y Debugging

### Niveles de Logging

```javascript
const LOG_LEVELS = {
  ERROR: 0,   // Errores críticos
  WARN: 1,    // Advertencias
  INFO: 2,    // Información general
  DEBUG: 3,   // Debug detallado
  TRACE: 4    // Trace completo (incluye ticks)
};

let currentLogLevel = CONFIG.debugMode ? LOG_LEVELS.DEBUG : LOG_LEVELS.INFO;

function log(level, message, data = null) {
  if (level <= currentLogLevel) {
    const timestamp = moment().format("HH:mm:ss.SSS");
    const levelStr = Object.keys(LOG_LEVELS)[level];
    
    console.log(`[${timestamp}] [${levelStr}] ${message}`);
    
    if (data && currentLogLevel >= LOG_LEVELS.DEBUG) {
      console.log(JSON.stringify(data, null, 2));
    }
  }
}
```

### Debug de Indicadores

```javascript
function debugIndicators() {
  if (!CONFIG.debugMode) return;
  
  console.log("\n=== INDICATOR VALUES ===");
  console.log(`Fast EMA: ${currentFastEMA?.toFixed(2) || "N/A"}`);
  console.log(`Slow EMA: ${currentSlowEMA?.toFixed(2) || "N/A"}`);
  console.log(`RSI: ${currentRSI?.toFixed(2) || "N/A"}`);
  
  if (CONFIG.strategy === "renFlow") {
    console.log(`Renko Blocks: ${renkoBlocks.length}`);
    console.log(`Current Block Price: ${currentBlockPrice}`);
    console.log(`ATR: ${calculateATR(historicalCandles, CONFIG.atrPeriod).toFixed(2)}`);
  }
  
  if (position) {
    console.log("\n=== CURRENT POSITION ===");
    console.log(`Side: ${position.side}`);
    console.log(`Entry: ${position.entryPrice}`);
    console.log(`Current P&L: ${calculateCurrentPnL(position)}`);
    console.log(`Stop Loss: ${position.stopLoss}`);
    console.log(`Trailing: ${position.trailActive ? position.trailingStop : "Not Active"}`);
  }
}

// Llamar periódicamente
setInterval(debugIndicators, 60000); // Cada minuto
```

### Monitoreo de Performance

```javascript
class PerformanceMonitor {
  constructor() {
    this.metrics = {
      candlesProcessed: 0,
      signalsGenerated: 0,
      tradesOpened: 0,
      tradesClosed: 0,
      errors: 0,
      lastUpdate: new Date(),
      uptime: process.uptime()
    };
  }
  
  recordCandle() {
    this.metrics.candlesProcessed++;
    this.metrics.lastUpdate = new Date();
  }
  
  recordSignal(type) {
    this.metrics.signalsGenerated++;
    console.log(`[SIGNAL] ${type} signal generated`);
  }
  
  recordTrade(action) {
    if (action === "open") {
      this.metrics.tradesOpened++;
    } else if (action === "close") {
      this.metrics.tradesClosed++;
    }
  }
  
  recordError(error) {
    this.metrics.errors++;
    console.error(`[ERROR] ${error.message}`);
  }
  
  getReport() {
    return {
      ...this.metrics,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
      avgCandlesPerMinute: this.metrics.candlesProcessed / (process.uptime() / 60)
    };
  }
}

const monitor = new PerformanceMonitor();
```

### Health Check Endpoint

```javascript
// Agregar servidor HTTP para health checks
const express = require("express");
const app = express();

app.get("/health", (req, res) => {
  const health = {
    status: "running",
    timestamp: new Date(),
    config: {
      symbol: CONFIG.symbol,
      strategy: CONFIG.strategy,
      mode: CONFIG.tradovateAPI ? "LIVE" : "SIMULATION"
    },
    position: position ? {
      side: position.side,
      entryPrice: position.entryPrice,
      currentPnL: calculateCurrentPnL(position)
    } : null,
    metrics: monitor.getReport()
  };
  
  res.json(health);
});

app.listen(3001, () => {
  console.log("Health check endpoint available at http://localhost:3001/health");
});
```

### Alertas y Notificaciones

```javascript
// Sistema de alertas
class AlertSystem {
  constructor() {
    this.alerts = [];
  }
  
  sendAlert(type, message, data) {
    const alert = {
      type,
      message,
      data,
      timestamp: new Date()
    };
    
    this.alerts.push(alert);
    
    // Log siempre
    console.log(`[ALERT] [${type}] ${message}`);
    
    // Acciones según tipo
    switch(type) {
      case "TRADE_OPENED":
        this.notifyTradeOpen(data);
        break;
      case "TRADE_CLOSED":
        this.notifyTradeClose(data);
        break;
      case "STOP_HIT":
        this.notifyStopHit(data);
        break;
      case "ERROR":
        this.notifyError(data);
        break;
    }
  }
  
  notifyTradeOpen(trade) {
    // Aquí podrías enviar email, SMS, Discord, etc.
    console.log(`📈 TRADE OPENED: ${trade.side} @ ${trade.entryPrice}`);
  }
  
  notifyTradeClose(trade) {
    const emoji = trade.profitLoss > 0 ? "✅" : "❌";
    console.log(`${emoji} TRADE CLOSED: P/L = $${trade.profitLoss.toFixed(2)}`);
  }
  
  notifyStopHit(trade) {
    console.log(`🛑 STOP LOSS HIT: ${trade.side} position closed`);
  }
  
  notifyError(error) {
    console.error(`⚠️ ERROR: ${error.message}`);
    // En producción, enviar alerta crítica
  }
}

const alertSystem = new AlertSystem();
```

### Logs Estructurados

```javascript
// Winston logger para producción
const winston = require("winston");

const logger = winston.createLogger({
  level: CONFIG.debugMode ? "debug" : "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    // Archivo para todos los logs
    new winston.transports.File({ 
      filename: `logs/${CONFIG.strategy}-${moment().format("YYYY-MM-DD")}.log`
    }),
    // Archivo separado para errores
    new winston.transports.File({ 
      filename: `logs/errors-${moment().format("YYYY-MM-DD")}.log`,
      level: "error"
    }),
    // Consola para desarrollo
    new winston.transports.Console({
      format: winston.format.simple()
    })
  ]
});

// Reemplazar console.log con logger
console.log = (...args) => logger.info(args.join(" "));
console.error = (...args) => logger.error(args.join(" "));
console.warn = (...args) => logger.warn(args.join(" "));
```

---

## 🛡️ Manejo de Errores y Reconexión

### Reconexión Automática

```javascript
class ReconnectionManager {
  constructor(connectFunction, options = {}) {
    this.connectFunction = connectFunction;
    this.maxRetries = options.maxRetries || 10;
    this.baseDelay = options.baseDelay || 1000;
    this.maxDelay = options.maxDelay || 60000;
    this.retryCount = 0;
    this.isConnected = false;
  }
  
  async connect() {
    try {
      await this.connectFunction();
      this.isConnected = true;
      this.retryCount = 0;
      console.log("✓ Connected successfully");
    } catch (error) {
      this.isConnected = false;
      await this.handleReconnection(error);
    }
  }
  
  async handleReconnection(error) {
    console.error(`Connection failed: ${error.message}`);
    
    if (this.retryCount >= this.maxRetries) {
      console.error("Max reconnection attempts reached. Exiting...");
      process.exit(1);
    }
    
    // Exponential backoff
    const delay = Math.min(
      this.baseDelay * Math.pow(2, this.retryCount),
      this.maxDelay
    );
    
    console.log(`Reconnecting in ${delay}ms... (attempt ${this.retryCount + 1}/${this.maxRetries})`);
    
    this.retryCount++;
    await new Promise(resolve => setTimeout(resolve, delay));
    
    await this.connect();
  }
  
  onDisconnect() {
    this.isConnected = false;
    console.warn("Disconnected. Initiating reconnection...");
    this.connect();
  }
}

// Uso
const dataReconnector = new ReconnectionManager(
  () => connectToDataProvider(),
  { maxRetries: 10, baseDelay: 2000 }
);
```

### Manejo de Errores Críticos

```javascript
// Error handler global
process.on("uncaughtException", async (error) => {
  console.error("UNCAUGHT EXCEPTION:", error);
  
  // Cerrar posiciones de emergencia
  if (position && CONFIG.tradovateAPI) {
    try {
      console.log("Emergency: Closing open position...");
      await closePosition(position, lastKnownPrice, new Date(), "error");
    } catch (closeError) {
      console.error("Failed to close position:", closeError);
    }
  }
  
  // Guardar estado
  try {
    await saveEmergencyState();
  } catch (saveError) {
    console.error("Failed to save state:", saveError);
  }
  
  // Salir
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("UNHANDLED REJECTION at:", promise, "reason:", reason);
  // No salir, pero registrar para investigación
  alertSystem.sendAlert("ERROR", "Unhandled Promise Rejection", { reason });
});

// Guardar estado de emergencia
async function saveEmergencyState() {
  const state = {
    timestamp: new Date(),
    position: position,
    lastCandle: lastProcessedCandle,
    indicators: {
      fastEMA: currentFastEMA,
      slowEMA: currentSlowEMA,
      rsi: currentRSI
    },
    config: CONFIG
  };
  
  const fs = require("fs");
  fs.writeFileSync(
    `emergency_state_${Date.now()}.json`,
    JSON.stringify(state, null, 2)
  );
}
```

---

## 📝 Resumen y Mejores Prácticas

### Checklist de Inicio

- [ ] MongoDB está corriendo
- [ ] Variables de entorno configuradas
- [ ] API keys válidas
- [ ] Cuenta Tradovate activa (si trading real)
- [ ] Símbolo de futuros válido
- [ ] Horario de mercado abierto
- [ ] Sin posiciones abiertas previas

### Mejores Prácticas

1. **Siempre empezar en simulación** antes de ir a live
2. **Monitorear los primeros trades** activamente
3. **Configurar stops conservadores** al principio
4. **Revisar logs diariamente** para detectar anomalías
5. **Hacer backups de trades** regularmente
6. **Tener kill switch** para emergencias
7. **No operar en eventos importantes** sin supervisión
8. **Validar datos del feed** antes de ejecutar

### Comandos Útiles

```bash
# Ver logs en tiempo real
tail -f logs/zenflow-*.log

# Monitorear MongoDB
mongo rabbitHoleDB --eval "db.trades.find().sort({entryTime:-1}).limit(5).pretty()"

# Check de salud
curl http://localhost:3001/health | jq

# Backup de emergencia
mongodump --db rabbitHoleDB --out backup_$(date +%Y%m%d)

# Matar proceso de emergencia
pkill -f zenFlowLive.js
```

### Troubleshooting Común

| Problema | Solución |
|----------|----------|
| "Cannot connect to MongoDB" | Iniciar MongoDB: `mongod` |
| "Invalid API credentials" | Verificar .env y credenciales Tradovate |
| "No data received" | Verificar proveedor de datos y API key |
| "Order rejected" | Verificar margen disponible y horario de mercado |
| "Position not closing" | Verificar conexión y estado de orden |
| "High latency" | Cambiar servidor o proveedor de datos |

---

*Última actualización: Agosto 15, 2025*
*Versión del sistema: 2.0.0*
*Estado: Producción Ready*