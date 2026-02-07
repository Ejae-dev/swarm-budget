#!/usr/bin/env node

const { program } = require('commander');
const chalk = require('chalk');
const Table = require('cli-table3');
const Conf = require('conf').default;
const ora = require('ora');

const config = new Conf({ projectName: 'swarm-budget' });

// Model pricing per 1M tokens (USD)
const PRICING = {
  'opus-4.6': { input: 15.00, output: 75.00, name: 'Opus 4.6' },
  'opus-4.5': { input: 15.00, output: 75.00, name: 'Opus 4.5' },
  'sonnet-4.5': { input: 3.00, output: 15.00, name: 'Sonnet 4.5' },
  'haiku-4.5': { input: 0.80, output: 4.00, name: 'Haiku 4.5' },
  'codex-5.3': { input: 2.00, output: 8.00, name: 'Codex 5.3' },
  'gpt-4o': { input: 2.50, output: 10.00, name: 'GPT-4o' },
};

function getSession() {
  return config.get('session') || {
    name: null,
    agents: {},
    budgetLimit: null,
    startedAt: null,
  };
}

function saveSession(session) {
  config.set('session', session);
}

function formatCost(cost) {
  if (cost < 0.01) return `$${cost.toFixed(4)}`;
  if (cost < 1) return `$${cost.toFixed(3)}`;
  return `$${cost.toFixed(2)}`;
}

function formatTokens(tokens) {
  if (tokens >= 1000000) return `${(tokens / 1000000).toFixed(2)}M`;
  if (tokens >= 1000) return `${(tokens / 1000).toFixed(1)}k`;
  return tokens.toString();
}

function calculateCost(model, inputTokens, outputTokens) {
  const pricing = PRICING[model];
  if (!pricing) return 0;
  const inputCost = (inputTokens / 1000000) * pricing.input;
  const outputCost = (outputTokens / 1000000) * pricing.output;
  return inputCost + outputCost;
}

function checkBudget(session) {
  if (!session.budgetLimit) return;

  let totalCost = 0;
  for (const agent of Object.values(session.agents)) {
    totalCost += agent.cost;
  }

  const percentage = (totalCost / session.budgetLimit) * 100;

  if (percentage >= 100) {
    console.log(chalk.red.bold('\n⚠️  BUDGET EXCEEDED!'));
    console.log(chalk.red(`   Spent: ${formatCost(totalCost)} / Limit: ${formatCost(session.budgetLimit)}`));
  } else if (percentage >= 80) {
    console.log(chalk.yellow.bold('\n⚠️  Budget warning: 80% used'));
    console.log(chalk.yellow(`   Spent: ${formatCost(totalCost)} / Limit: ${formatCost(session.budgetLimit)}`));
  } else if (percentage >= 50) {
    console.log(chalk.cyan(`\n📊 Budget: ${percentage.toFixed(1)}% used (${formatCost(totalCost)} / ${formatCost(session.budgetLimit)})`));
  }
}

program
  .name('swarm-budget')
  .description('Track and estimate costs for AI agent swarms')
  .version('1.0.0');

program
  .command('start')
  .description('Start a new tracking session')
  .option('-n, --name <name>', 'Session name', 'default')
  .option('-b, --budget <amount>', 'Budget limit in USD')
  .action((opts) => {
    const session = {
      name: opts.name,
      agents: {},
      budgetLimit: opts.budget ? parseFloat(opts.budget) : null,
      startedAt: new Date().toISOString(),
    };
    saveSession(session);

    console.log(chalk.green.bold('✓ Session started'));
    console.log(chalk.dim(`  Name: ${session.name}`));
    if (session.budgetLimit) {
      console.log(chalk.dim(`  Budget: ${formatCost(session.budgetLimit)}`));
    }
  });

program
  .command('track')
  .description('Track token usage for an agent')
  .argument('<agent>', 'Agent name/ID')
  .requiredOption('-m, --model <model>', 'Model used (opus-4.6, sonnet-4.5, haiku-4.5, codex-5.3, gpt-4o)')
  .requiredOption('-i, --input <tokens>', 'Input tokens')
  .requiredOption('-o, --output <tokens>', 'Output tokens')
  .action((agent, opts) => {
    const session = getSession();
    if (!session.startedAt) {
      console.log(chalk.yellow('No active session. Run `swarm-budget start` first.'));
      return;
    }

    const model = opts.model.toLowerCase();
    if (!PRICING[model]) {
      console.log(chalk.red(`Unknown model: ${opts.model}`));
      console.log(chalk.dim(`Available: ${Object.keys(PRICING).join(', ')}`));
      return;
    }

    const inputTokens = parseInt(opts.input);
    const outputTokens = parseInt(opts.output);
    const cost = calculateCost(model, inputTokens, outputTokens);

    if (!session.agents[agent]) {
      session.agents[agent] = {
        model,
        inputTokens: 0,
        outputTokens: 0,
        cost: 0,
        calls: 0,
      };
    }

    session.agents[agent].inputTokens += inputTokens;
    session.agents[agent].outputTokens += outputTokens;
    session.agents[agent].cost += cost;
    session.agents[agent].calls += 1;
    session.agents[agent].model = model;

    saveSession(session);

    console.log(chalk.green(`✓ Tracked ${formatTokens(inputTokens)} in / ${formatTokens(outputTokens)} out for ${chalk.bold(agent)}`));
    console.log(chalk.dim(`  This call: ${formatCost(cost)} | Agent total: ${formatCost(session.agents[agent].cost)}`));

    checkBudget(session);
  });

program
  .command('status')
  .description('Show current session status')
  .action(() => {
    const session = getSession();
    if (!session.startedAt) {
      console.log(chalk.yellow('No active session. Run `swarm-budget start` first.'));
      return;
    }

    console.log(chalk.bold.cyan('\n📊 Swarm Budget Status\n'));
    console.log(chalk.dim(`Session: ${session.name}`));
    console.log(chalk.dim(`Started: ${new Date(session.startedAt).toLocaleString()}`));

    const agents = Object.entries(session.agents);
    if (agents.length === 0) {
      console.log(chalk.dim('\nNo agent activity tracked yet.'));
      return;
    }

    const table = new Table({
      head: [
        chalk.white.bold('Agent'),
        chalk.white.bold('Model'),
        chalk.white.bold('Calls'),
        chalk.white.bold('Input'),
        chalk.white.bold('Output'),
        chalk.white.bold('Cost'),
      ],
      style: { head: [], border: [] },
    });

    let totalCost = 0;
    let totalInput = 0;
    let totalOutput = 0;

    for (const [name, data] of agents.sort((a, b) => b[1].cost - a[1].cost)) {
      table.push([
        chalk.cyan(name),
        PRICING[data.model]?.name || data.model,
        data.calls,
        formatTokens(data.inputTokens),
        formatTokens(data.outputTokens),
        chalk.green(formatCost(data.cost)),
      ]);
      totalCost += data.cost;
      totalInput += data.inputTokens;
      totalOutput += data.outputTokens;
    }

    table.push([
      chalk.bold('TOTAL'),
      '',
      '',
      chalk.bold(formatTokens(totalInput)),
      chalk.bold(formatTokens(totalOutput)),
      chalk.bold.green(formatCost(totalCost)),
    ]);

    console.log('\n' + table.toString());

    if (session.budgetLimit) {
      const percentage = (totalCost / session.budgetLimit) * 100;
      const remaining = session.budgetLimit - totalCost;

      console.log('\n' + chalk.bold('Budget:'));

      const barWidth = 30;
      const filled = Math.min(Math.round((percentage / 100) * barWidth), barWidth);
      const empty = barWidth - filled;

      let barColor = chalk.green;
      if (percentage >= 80) barColor = chalk.red;
      else if (percentage >= 50) barColor = chalk.yellow;

      const bar = barColor('█'.repeat(filled)) + chalk.dim('░'.repeat(empty));
      console.log(`  [${bar}] ${percentage.toFixed(1)}%`);
      console.log(chalk.dim(`  Remaining: ${formatCost(remaining)}`));
    }
  });

program
  .command('estimate')
  .description('Estimate cost for a planned operation')
  .requiredOption('-m, --model <model>', 'Model to use')
  .requiredOption('-i, --input <tokens>', 'Expected input tokens')
  .requiredOption('-o, --output <tokens>', 'Expected output tokens')
  .option('-a, --agents <count>', 'Number of agents', '1')
  .option('-r, --rounds <count>', 'Number of rounds/iterations', '1')
  .action((opts) => {
    const model = opts.model.toLowerCase();
    if (!PRICING[model]) {
      console.log(chalk.red(`Unknown model: ${opts.model}`));
      console.log(chalk.dim(`Available: ${Object.keys(PRICING).join(', ')}`));
      return;
    }

    const inputTokens = parseInt(opts.input);
    const outputTokens = parseInt(opts.output);
    const agents = parseInt(opts.agents);
    const rounds = parseInt(opts.rounds);

    const singleCost = calculateCost(model, inputTokens, outputTokens);
    const totalCost = singleCost * agents * rounds;

    console.log(chalk.bold.cyan('\n💰 Cost Estimate\n'));

    const table = new Table({ style: { head: [], border: [] } });
    table.push(
      [chalk.dim('Model'), PRICING[model].name],
      [chalk.dim('Input tokens'), formatTokens(inputTokens)],
      [chalk.dim('Output tokens'), formatTokens(outputTokens)],
      [chalk.dim('Cost per call'), formatCost(singleCost)],
      ['', ''],
      [chalk.dim('Agents'), agents],
      [chalk.dim('Rounds'), rounds],
      [chalk.dim('Total calls'), agents * rounds],
      ['', ''],
      [chalk.bold('Estimated total'), chalk.bold.green(formatCost(totalCost))],
    );

    console.log(table.toString());

    // Weekly projection
    const hourlyRate = totalCost;
    const dailyEstimate = hourlyRate * 8;
    const weeklyEstimate = dailyEstimate * 5;

    console.log(chalk.dim('\nProjections (if this pattern repeats):'));
    console.log(chalk.dim(`  Per day (8h): ${formatCost(dailyEstimate)}`));
    console.log(chalk.dim(`  Per week (5d): ${formatCost(weeklyEstimate)}`));
  });

program
  .command('pricing')
  .description('Show current model pricing')
  .action(() => {
    console.log(chalk.bold.cyan('\n💵 Model Pricing (per 1M tokens)\n'));

    const table = new Table({
      head: [
        chalk.white.bold('Model'),
        chalk.white.bold('Input'),
        chalk.white.bold('Output'),
      ],
      style: { head: [], border: [] },
    });

    for (const [key, data] of Object.entries(PRICING)) {
      table.push([
        data.name,
        chalk.green(`$${data.input.toFixed(2)}`),
        chalk.yellow(`$${data.output.toFixed(2)}`),
      ]);
    }

    console.log(table.toString());
  });

program
  .command('reset')
  .description('Clear current session')
  .action(() => {
    const spinner = ora('Clearing session...').start();
    config.clear();
    spinner.succeed('Session cleared');
  });

program
  .command('budget')
  .description('Set or update budget limit')
  .argument('<amount>', 'Budget limit in USD')
  .action((amount) => {
    const session = getSession();
    if (!session.startedAt) {
      console.log(chalk.yellow('No active session. Run `swarm-budget start` first.'));
      return;
    }

    session.budgetLimit = parseFloat(amount);
    saveSession(session);

    console.log(chalk.green(`✓ Budget set to ${formatCost(session.budgetLimit)}`));
    checkBudget(session);
  });

program.parse();
