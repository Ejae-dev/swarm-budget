# swarm-budget

track and estimate costs for ai agent swarms. because @stewartcelani hitting pay-as-you-go tier in one week is a real problem.

## install

```bash
npm install -g swarm-budget
# or run directly
npx swarm-budget
```

## usage

```bash
# start a tracking session with a budget limit
swarm-budget start --name "my-project" --budget 50

# track token usage per agent
swarm-budget track agent-1 --model opus-4.6 --input 5000 --output 2000
swarm-budget track agent-2 --model sonnet-4.5 --input 8000 --output 3000
swarm-budget track agent-3 --model codex-5.3 --input 10000 --output 5000

# check status
swarm-budget status

# estimate costs before running
swarm-budget estimate --model opus-4.6 --input 10000 --output 5000 --agents 16 --rounds 10

# see model pricing
swarm-budget pricing

# update budget limit
swarm-budget budget 100

# reset session
swarm-budget reset
```

## supported models

| model | input (per 1M) | output (per 1M) |
|-------|---------------|-----------------|
| opus-4.6 | $15.00 | $75.00 |
| opus-4.5 | $15.00 | $75.00 |
| sonnet-4.5 | $3.00 | $15.00 |
| haiku-4.5 | $0.80 | $4.00 |
| codex-5.3 | $2.00 | $8.00 |
| gpt-4o | $2.50 | $10.00 |

## why

agent swarms are powerful but expensive. running 16 opus agents for a complex task can cost hundreds of dollars. this tool helps you:

- track costs per agent in real-time
- set budget limits with alerts at 50%, 80%, 100%
- estimate costs before running expensive operations
- project daily/weekly spending based on patterns

## license

MIT
