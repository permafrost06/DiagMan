// The checked-in migrations predate the template flags used by the report editor.
const { createClient } = require('@libsql/client/web');

async function main() {
	const db = createClient({ url: 'http://127.0.0.1:8080' });
	const { rows } = await db.execute('PRAGMA table_info(reports)');
	if (!rows.length) throw new Error('Run pnpm db:push on the local database first.');
	for (const flag of ['hidden', 'favorite', 'autogen']) {
		if (!rows.some((column) => column.name === flag)) {
			await db.execute(`ALTER TABLE reports ADD COLUMN ${flag} INTEGER DEFAULT 0`);
		}
	}
}

main();
