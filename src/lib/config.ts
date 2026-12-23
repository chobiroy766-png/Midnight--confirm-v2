import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  DISCORD_TOKEN: z.string().min(1, 'DISCORD_TOKEN is required'),
  DISCORD_CLIENT_ID: z.string().min(1, 'DISCORD_CLIENT_ID is required'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DASHBOARD_URL: z.string().url().default('http://localhost:3000'),
  DEV_GUILD_ID: z.string().optional().transform((v) => (v ? v : undefined)),
  REGISTER_COMMANDS_ON_START: z.string().default('true'),
  PORT: z.coerce.number().default(8080),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}

export const env = parsed.data;

export const BRAND = {
  name: 'Midnight',
  color: 0x9d4edd,
  footer: 'Midnight • Carry Services',
};
