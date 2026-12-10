/**
 * Liveness (/health) and readiness (/ready) endpoints on the real app.js.
 * The DB is mocked: /ready must report 200 only when the database answers
 * and the process is not shutting down.
 */
const request = require('supertest');

jest.mock('archiver', () => jest.fn());

const mockCheckConnection = jest.fn();
jest.mock('../../db', () => ({
  query: jest.fn(),
  getClient: jest.fn(),
  withTransaction: jest.fn(),
  pool: { end: jest.fn() },
  checkConnection: (...args) => mockCheckConnection(...args),
}));

const app = require('../../app');

describe('health endpoints', () => {
  beforeEach(() => {
    mockCheckConnection.mockReset();
    app.locals.shuttingDown = false;
  });

  it('/health answers 200 without touching the database', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('healthy');
    expect(mockCheckConnection).not.toHaveBeenCalled();
  });

  it('/ready answers 200 when the database is reachable', async () => {
    mockCheckConnection.mockResolvedValue();
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ready');
  });

  it('/ready answers 503 without leaking the error when the database is down', async () => {
    mockCheckConnection.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432'));
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: 'unavailable' });
    expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
  });

  it('/ready answers 503 while shutting down, even if the database is up', async () => {
    mockCheckConnection.mockResolvedValue();
    app.locals.shuttingDown = true;
    const res = await request(app).get('/ready');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('shutting_down');
    expect(mockCheckConnection).not.toHaveBeenCalled();
  });
});
