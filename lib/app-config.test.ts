import { describe, expect, it } from 'vitest';
import { getAppConfig } from './app-config';

describe('getAppConfig', () => {
  it('sends the production docs host (dev.blueticks.co) to the production app', () => {
    expect(getAppConfig('dev.blueticks.co').APP_ENDPOINT).toBe('https://app.blueticks.co');
  });

  it('defaults to the production app when no hostname is known (server render)', () => {
    expect(getAppConfig(undefined).APP_ENDPOINT).toBe('https://app.blueticks.co');
  });

  it('keeps staging hostnames on the staging app', () => {
    expect(getAppConfig('staging--blueticks-docs.netlify.app').APP_ENDPOINT).toBe('https://staging--blueticks-app.netlify.app');
  });

  it('keeps local hosts on the local app', () => {
    expect(getAppConfig('localhost').APP_ENDPOINT).toBe('http://localhost:3010');
  });
});
