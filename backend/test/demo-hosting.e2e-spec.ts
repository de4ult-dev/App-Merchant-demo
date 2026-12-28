import { PNG, TestServer, signIn, startServer } from './helpers';
import { DemoSeedOnce } from '../src/seed/demo/demo-seed-once';
import { STORAGE_SERVICE, StorageService } from '../src/storage/storage.interface';

describe('Hosting without a disk or a shell', () => {
  let server: TestServer;

  beforeAll(async () => {
    process.env.STORAGE_DRIVER = 'mongo';
    server = await startServer();
  });

  afterAll(async () => {
    await server.close();
    process.env.STORAGE_DRIVER = 'local';
  });

  it('keeps uploaded files in the database', async () => {
    const storage = server.app.get<StorageService>(STORAGE_SERVICE);
    const { user, accessToken } = (await signIn(server.api, '+201000000601')) as any;
    const { key } = await storage.put({ buffer: PNG, mimeType: 'image/png', prefix: 'logo', ownerId: user.id });

    const response = await fetch(`${server.baseUrl}/api/files/${key}`, { headers: { authorization: `Bearer ${accessToken}` } });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await response.arrayBuffer()).equals(PNG)).toBe(true);

    await storage.remove(key);
    expect(await storage.stat(key)).toBeNull();
    const gone = await server.api.get(`/api/files/${key}`, { token: accessToken });
    expect(gone.status).toBe(404);
  });

  it('seeds the demo data once and then leaves it alone', async () => {
    const seed = server.app.get(DemoSeedOnce);
    expect(await seed.run()).toBe(true);
    const users = server.connection.collection('users');
    await users.updateOne({ mobile: '+201500000021' }, { $set: { name: 'renamed by a tester' } });

    expect(await seed.run()).toBe(false);
    expect((await users.findOne({ mobile: '+201500000021' }))?.name).toBe('renamed by a tester');
  });
});
