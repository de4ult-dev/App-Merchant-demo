import { createBuyer, signIn, signInAsSuperAdmin, startServer, TestServer } from './helpers';
import { startOfZoneDay, zoneParts } from '../src/common/utils/day';

const CAIRO = 'Africa/Cairo';
const MINUTE = 60 * 1000;

/**
 * Which day a price move belongs to. The app's day starts at midnight in Cairo, so a
 * move at 00:30 Cairo is today's move even though it is still yesterday in UTC, and a
 * move at 23:30 Cairo is yesterday's.
 */
describe('The day the price screens count from (e2e)', () => {
  let server: TestServer;
  let api: TestServer['api'];
  let distributorToken: string;
  let modelId: string;
  let readerToken: string;

  const cairoToday = () => zoneParts(new Date(), CAIRO).dateKey;
  const cairoYesterday = () =>
    zoneParts(new Date(Date.now() - 24 * 60 * MINUTE), CAIRO).dateKey;

  /** Put the move on the clock at a given instant: the only way to test a late-night move. */
  const moveSnapshotsTo = async (when: Date) => {
    await server.connection
      .collection('price_history')
      .updateMany({}, { $set: { recordedAt: when } });
  };

  beforeAll(async () => {
    server = await startServer();
    api = server.api;
    const adminToken = (await signInAsSuperAdmin(api)).accessToken;

    const created = await api.post(
      '/api/admin/phone-models',
      { brand: 'Samsung', model: 'Galaxy A55' },
      { token: adminToken },
    );
    modelId = created.body.phoneModel.id;

    await api.post(
      '/api/admin/distributors',
      { mobile: '+201130000001', companyName: 'شركة الأسعار' },
      { token: adminToken },
    );
    distributorToken = (await signIn(api, '+201130000001')).accessToken;
    readerToken = (await createBuyer(api, '+201130000002')).accessToken;

    // One real move: 50,000 down to 49,000.
    await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 50000 }, { token: distributorToken });
    await api.put(`/api/distributor/selling-prices/${modelId}`, { sellingPrice: 49000 }, { token: distributorToken });
  });

  afterAll(async () => {
    await server.close();
  });

  it('counts a move just after Cairo midnight as today', async () => {
    const justAfterMidnight = new Date(startOfZoneDay(new Date(), CAIRO).getTime() + 30 * MINUTE);
    await moveSnapshotsTo(justAfterMidnight);

    // This is what makes the test bite: the same moment is still the previous day in UTC,
    // so a boundary drawn at midnight UTC would leave the move off today's page.
    const utcMidnight = new Date();
    utcMidnight.setUTCHours(0, 0, 0, 0);
    expect(justAfterMidnight.getTime()).toBeLessThan(utcMidnight.getTime());

    const today = await api.get('/api/market-prices/changes/today', { token: readerToken });
    expect(today.status).toBe(200);
    expect(today.body.date).toBe(cairoToday());
    const row = today.body.changes.find((change: any) => change.phoneModel.id === modelId);
    expect(row).toBeTruthy();
    expect(row.openPrice).toBe(50000);
    expect(row.currentPrice).toBe(49000);
    expect(row.delta).toBe(-1000);
    expect(row.direction).toBe('down');

    const counters = await api.get('/api/market-prices/summary', { token: readerToken });
    expect(counters.body.changedToday).toBe(1);
    expect(counters.body.down).toBe(1);

    expect(today.body.changed).toBe(1);
    expect(today.body.down).toBe(1);
  });

  it('counts a move late in the Cairo evening as yesterday, not today', async () => {
    const lateYesterday = new Date(startOfZoneDay(new Date(), CAIRO).getTime() - 30 * MINUTE);
    await moveSnapshotsTo(lateYesterday);

    const today = await api.get('/api/market-prices/changes/today', { token: readerToken });
    expect(
      today.body.changes.find((change: any) => change.phoneModel.id === modelId),
    ).toBeUndefined();

    const yesterday = await api.get(`/api/market-prices/changes/today?date=${cairoYesterday()}`, {
      token: readerToken,
    });
    const row = yesterday.body.changes.find((change: any) => change.phoneModel.id === modelId);
    expect(row).toBeTruthy();
    expect(row.delta).toBe(-1000);
  });

  it('groups the per-day history on the same midnight', async () => {
    const justAfterMidnight = new Date(startOfZoneDay(new Date(), CAIRO).getTime() + 30 * MINUTE);
    await moveSnapshotsTo(justAfterMidnight);

    const history = await api.get(`/api/market-prices/${modelId}/history?days=7`, { token: readerToken });
    expect(history.status).toBe(200);
    expect(history.body.series.length).toBe(1);
    expect(history.body.series[0].date).toBe(cairoToday());
  });
});
