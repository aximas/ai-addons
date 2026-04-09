#!/usr/bin/env node
/**
 * Commit message agent — generates a conventional commit message from staged changes.
 * Usage: node scripts/commit-agent.mjs
 * Requires: ANTHROPIC_API_KEY env variable
 */

import { execSync } from 'child_process';
import * as readline from 'readline';

const API_KEY = process.env.ANTHROPIC_API_KEY;

if (!API_KEY) {
	console.error('Error: ANTHROPIC_API_KEY is not set.');
	process.exit(1);
}

function getStagedDiff() {
	try {
		const diff = execSync('git diff --staged', { encoding: 'utf8' });
		if (!diff.trim()) {
			console.error('No staged changes found. Run "git add" first.');
			process.exit(1);
		}
		return diff;
	} catch {
		console.error('Failed to get staged diff. Are you in a git repository?');
		process.exit(1);
	}
}

async function generateCommitMessage(diff) {
	const response = await fetch('https://api.anthropic.com/v1/messages', {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'x-api-key': API_KEY,
			'anthropic-version': '2023-06-01'
		},
		body: JSON.stringify({
			model: 'claude-haiku-4-5',
			max_tokens: 256,
			messages: [
				{
					role: 'user',
					content: `Generate a concise git commit message for the following staged changes.

Rules:
- Use conventional commits format: <type>(<scope>): <description>
- Types: feat, fix, refactor, style, chore, docs, test
- Keep the subject line under 72 characters
- Write in English
- No bullet points, just one line
- Output ONLY the commit message, nothing else

Staged diff:
\`\`\`
${diff.slice(0, 8000)}
\`\`\``
				}
			]
		})
	});

	if (!response.ok) {
		const error = await response.json();
		console.error('API error:', error.error?.message ?? response.statusText);
		process.exit(1);
	}

	const data = await response.json();
	return data.content[0].text.trim();
}

async function prompt(question) {
	const rl = readline.createInterface({
		input: process.stdin,
		output: process.stdout
	});
	return new Promise(resolve => {
		rl.question(question, answer => {
			rl.close();
			resolve(answer.trim());
		});
	});
}

async function main() {
	console.log('Analyzing staged changes...\n');

	const diff = getStagedDiff();
	const message = await generateCommitMessage(diff);

	console.log('Suggested commit message:\n');
	console.log(`  ${message}\n`);

	const answer = await prompt('Commit with this message? [Y/n/e(dit)]: ');

	if (answer === '' || answer.toLowerCase() === 'y') {
		execSync(`git commit -m "${message.replace(/"/g, '\\"')}"`, {
			stdio: 'inherit'
		});
	} else if (answer.toLowerCase() === 'e') {
		// Write message to tmp file and open git commit editor
		execSync(`git commit -e -m "${message.replace(/"/g, '\\"')}"`, {
			stdio: 'inherit'
		});
	} else {
		console.log('Commit cancelled.');
	}
}

main();
