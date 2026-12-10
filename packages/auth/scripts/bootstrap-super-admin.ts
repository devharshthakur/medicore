import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

function parseArgs(argv: string[]): { email: string; name: string } {
  let email = '';
  let name = '';

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--') {
      continue;
    } else if (arg === '--email') {
      email = argv[index + 1] ?? '';
      index += 1;
    } else if (arg === '--name') {
      name = argv[index + 1] ?? '';
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Pass a valid address with --email');
  }

  if (!name.trim()) {
    throw new Error('Pass a name with --name');
  }

  return { email: email.toLowerCase(), name: name.trim() };
}

function readLine(question: string, hidden: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: process.stdin.isTTY,
    });

    if (hidden && process.stdin.isTTY) {
      (
        rl as unknown as { _writeToOutput: (value: string) => void }
      )._writeToOutput = (value: string) => {
        if (value.includes(question)) {
          process.stdout.write(question);
        }
      };
    } else {
      process.stdout.write(question);
    }

    rl.once('line', (line) => {
      rl.close();
      process.stdout.write('\n');
      resolve(line);
    });
    rl.once('error', reject);
  });
}

async function main(): Promise<void> {
  const rootEnvFile = fileURLToPath(new URL('../../../.env', import.meta.url));

  if (existsSync(rootEnvFile)) {
    process.loadEnvFile(rootEnvFile);
  }

  const args = parseArgs(process.argv.slice(2));

  const password =
    process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD ??
    (await readLine('Super Admin password: ', true));

  if (password.length < 8 || password.length > 128) {
    throw new Error('The password must be 8 to 128 characters');
  }

  const { closeDatabase, db, schema, writeAudit } = await import('@medcore/db');
  const { auth } = await import('../src/server.ts');
  const { eq } = await import('drizzle-orm');

  try {
    const context = await auth.$context;
    const passwordHash = await context.password.hash(password);
    const userId = randomUUID();

    try {
      await db.transaction(async (tx) => {
        const [guard] = await tx
          .insert(schema.systemSetting)
          .values({ key: 'super_admin_bootstrapped', value: userId })
          .onConflictDoNothing()
          .returning();

        if (!guard) {
          throw new Error(
            'This database already has a bootstrapped Super Admin',
          );
        }

        const [existing] = await tx
          .select({ id: schema.user.id })
          .from(schema.user)
          .where(eq(schema.user.email, args.email))
          .limit(1);

        if (existing) {
          throw new Error('An account with that email already exists');
        }

        await tx.insert(schema.user).values({
          id: userId,
          name: args.name,
          email: args.email,
          emailVerified: false,
          role: 'super-admin',
        });
        await tx.insert(schema.account).values({
          id: randomUUID(),
          accountId: userId,
          providerId: 'credential',
          userId,
          password: passwordHash,
        });
        await writeAudit(
          {
            actorId: userId,
            action: 'user.bootstrap',
            entityType: 'user',
            entityId: userId,
            metadata: { role: 'super-admin' },
          },
          tx,
        );
      });
    } catch (error) {
      throw new Error(
        error instanceof Error ? error.message : 'Bootstrap failed',
      );
    }

    try {
      await auth.api.sendVerificationOTP({
        body: { email: args.email, type: 'email-verification' },
      });
    } catch {
      throw new Error(
        `The Super Admin account was created but the verification email could not be sent. Start the local inbox, then resend the code from /auth/verify-email for ${args.email}.`,
      );
    }

    console.log(
      `Super Admin ${args.email} created. Verify the email, then sign in.`,
    );
  } finally {
    await closeDatabase(3);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Bootstrap failed');
  process.exit(1);
});
