require('dotenv').config();
const readline = require('readline');
const { spawn } = require('child_process');
const path = require('path');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

// Configuration defaults
const DEFAULT_CONFIG = {
  symbol: 'NQU5',
  timeSpan: '1m',
  dataProvider: 'rabbitHole', // Options: rabbitHole, barChart, polygon
  mode: 'live', // Options: live, simulated, backtest
};

// Color codes for terminal
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  red: '\x1b[31m'
};

function printHeader() {
  console.clear();
  console.log(`${colors.cyan}${colors.bright}
╔═══════════════════════════════════════════════╗
║           RabbitHole Trading System           ║
║              Strategy Launcher                ║
╚═══════════════════════════════════════════════╝
${colors.reset}`);
}

function printMenu() {
  console.log(`
${colors.yellow}Select Trading Strategy:${colors.reset}
  ${colors.green}1.${colors.reset} ZenFlow Strategy (EMA Crossover + RSI)
  ${colors.green}2.${colors.reset} RenFlow Strategy (Renko + CVD Reversal)
  
${colors.yellow}Select Mode:${colors.reset}
  ${colors.green}3.${colors.reset} Live Trading
  ${colors.green}4.${colors.reset} Simulated Trading
  ${colors.green}5.${colors.reset} Backtesting
  
${colors.yellow}Configuration:${colors.reset}
  ${colors.green}6.${colors.reset} Change Symbol (Current: ${colors.cyan}${DEFAULT_CONFIG.symbol}${colors.reset})
  ${colors.green}7.${colors.reset} Change Timeframe (Current: ${colors.cyan}${DEFAULT_CONFIG.timeSpan}${colors.reset})
  ${colors.green}8.${colors.reset} Change Data Provider (Current: ${colors.cyan}${DEFAULT_CONFIG.dataProvider}${colors.reset})
  
${colors.yellow}Actions:${colors.reset}
  ${colors.green}9.${colors.reset} Start Trading
  ${colors.green}0.${colors.reset} Exit
`);
}

let config = { ...DEFAULT_CONFIG };
let selectedStrategy = null;

function prompt(question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

async function selectSymbol() {
  console.log(`\n${colors.yellow}Available Symbols:${colors.reset}`);
  console.log('1. NQU5 - E-mini NASDAQ-100');
  console.log('2. ESU5 - E-mini S&P 500');
  console.log('3. YMU5 - E-mini Dow');
  console.log('4. RTYU5 - E-mini Russell 2000');
  console.log('5. Custom symbol');
  
  const choice = await prompt('\nSelect symbol (1-5): ');
  
  switch(choice) {
    case '1': config.symbol = 'NQU5'; break;
    case '2': config.symbol = 'ESU5'; break;
    case '3': config.symbol = 'YMU5'; break;
    case '4': config.symbol = 'RTYU5'; break;
    case '5': 
      config.symbol = await prompt('Enter custom symbol: ');
      break;
  }
}

async function selectTimeframe() {
  console.log(`\n${colors.yellow}Available Timeframes:${colors.reset}`);
  console.log('1. 1m - 1 minute');
  console.log('2. 5m - 5 minutes');
  console.log('3. 10m - 10 minutes');
  console.log('4. 15m - 15 minutes');
  console.log('5. 30m - 30 minutes');
  console.log('6. 1h - 1 hour');
  
  const choice = await prompt('\nSelect timeframe (1-6): ');
  
  switch(choice) {
    case '1': config.timeSpan = '1m'; break;
    case '2': config.timeSpan = '5m'; break;
    case '3': config.timeSpan = '10m'; break;
    case '4': config.timeSpan = '15m'; break;
    case '5': config.timeSpan = '30m'; break;
    case '6': config.timeSpan = '1h'; break;
  }
}

async function selectDataProvider() {
  console.log(`\n${colors.yellow}Available Data Providers:${colors.reset}`);
  console.log('1. RabbitHole Data Feed (Default)');
  console.log('2. BarChart Historical + OpenFeed Live');
  console.log('3. Polygon.io (Limited - Check your plan)');
  
  const choice = await prompt('\nSelect data provider (1-3): ');
  
  switch(choice) {
    case '1': config.dataProvider = 'rabbitHole'; break;
    case '2': config.dataProvider = 'barChart'; break;
    case '3': 
      config.dataProvider = 'polygon';
      console.log(`${colors.red}Warning: Polygon requires appropriate subscription for futures data${colors.reset}`);
      break;
  }
}

async function startTrading() {
  if (!selectedStrategy) {
    console.log(`${colors.red}Please select a strategy first!${colors.reset}`);
    await prompt('\nPress Enter to continue...');
    return;
  }
  
  console.log(`\n${colors.green}Starting ${selectedStrategy} with:${colors.reset}`);
  console.log(`Symbol: ${config.symbol}`);
  console.log(`Timeframe: ${config.timeSpan}`);
  console.log(`Mode: ${config.mode}`);
  console.log(`Data Provider: ${config.dataProvider}`);
  
  const confirm = await prompt('\nConfirm? (y/n): ');
  
  if (confirm.toLowerCase() === 'y') {
    rl.close();
    
    // Determine which script to run
    let scriptPath;
    if (config.mode === 'backtest') {
      scriptPath = selectedStrategy === 'ZenFlow' 
        ? './backTester/zenBackTester.js'
        : './backTester/renBackTester.js';
    } else {
      scriptPath = selectedStrategy === 'ZenFlow'
        ? './liveTrader/zenFlowLive.js'
        : './liveTrader/renFlowLive.js';
    }
    
    // Prepare environment variables
    const env = {
      ...process.env,
      TRADING_SYMBOL: config.symbol,
      TRADING_TIMESPAN: config.timeSpan,
      DATA_PROVIDER: config.dataProvider,
      TRADING_MODE: config.mode === 'simulated' ? 'sim' : 'live'
    };
    
    // Start the selected strategy
    console.log(`\n${colors.cyan}Launching ${selectedStrategy}...${colors.reset}\n`);
    
    const child = spawn('node', [scriptPath], {
      stdio: 'inherit',
      env: env
    });
    
    child.on('error', (error) => {
      console.error(`${colors.red}Error starting strategy:${colors.reset}`, error);
    });
    
    child.on('exit', (code) => {
      console.log(`\n${colors.yellow}Strategy exited with code ${code}${colors.reset}`);
      process.exit(code);
    });
  }
}

async function main() {
  printHeader();
  
  while (true) {
    printMenu();
    const choice = await prompt('\nEnter your choice: ');
    
    switch(choice) {
      case '1':
        selectedStrategy = 'ZenFlow';
        console.log(`${colors.green}Selected: ZenFlow Strategy${colors.reset}`);
        await prompt('\nPress Enter to continue...');
        break;
        
      case '2':
        selectedStrategy = 'RenFlow';
        console.log(`${colors.green}Selected: RenFlow Strategy${colors.reset}`);
        await prompt('\nPress Enter to continue...');
        break;
        
      case '3':
        config.mode = 'live';
        console.log(`${colors.green}Mode: Live Trading${colors.reset}`);
        await prompt('\nPress Enter to continue...');
        break;
        
      case '4':
        config.mode = 'simulated';
        console.log(`${colors.green}Mode: Simulated Trading${colors.reset}`);
        await prompt('\nPress Enter to continue...');
        break;
        
      case '5':
        config.mode = 'backtest';
        console.log(`${colors.green}Mode: Backtesting${colors.reset}`);
        await prompt('\nPress Enter to continue...');
        break;
        
      case '6':
        await selectSymbol();
        break;
        
      case '7':
        await selectTimeframe();
        break;
        
      case '8':
        await selectDataProvider();
        break;
        
      case '9':
        await startTrading();
        break;
        
      case '0':
        console.log(`\n${colors.yellow}Exiting RabbitHole Trading System...${colors.reset}`);
        rl.close();
        process.exit(0);
        break;
        
      default:
        console.log(`${colors.red}Invalid choice. Please try again.${colors.reset}`);
        await prompt('\nPress Enter to continue...');
    }
    
    printHeader();
  }
}

// Handle Ctrl+C gracefully
process.on('SIGINT', () => {
  console.log(`\n${colors.yellow}Shutting down gracefully...${colors.reset}`);
  rl.close();
  process.exit(0);
});

// Start the application
main().catch(error => {
  console.error(`${colors.red}Fatal error:${colors.reset}`, error);
  process.exit(1);
});