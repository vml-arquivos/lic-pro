import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';
import { verifySmtp } from '../src/email.js';

const mocks = vi.hoisted(() => ({
  verify: vi.fn(),
  close: vi.fn(),
  sendMail: vi.fn(),
  createTransport: vi.fn(),
}));
vi.mock('nodemailer', () => ({ default: { createTransport: mocks.createTransport } }));

const config = loadConfig({
  NODE_ENV: 'test',
  EMAIL_PROVIDER: 'smtp',
  SMTP_HOST: 'smtp.example.test',
  SMTP_FROM: 'noreply@example.test',
  SMTP_USER: 'example-user',
  SMTP_PASSWORD: 'example-password',
  SMTP_PORT: '465',
});

describe('verificação SMTP sem envio', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.verify.mockResolvedValue(true);
    mocks.createTransport.mockReturnValue({
      verify: mocks.verify,
      close: mocks.close,
      sendMail: mocks.sendMail,
    });
  });
  it('verifica conexão/autenticação e fecha sem enviar', async () => {
    await verifySmtp(config);
    expect(mocks.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ secure: true, port: 465, connectionTimeout: 10000 }),
    );
    expect(mocks.verify).toHaveBeenCalledOnce();
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
  it('propaga falha e sempre fecha a conexão', async () => {
    mocks.verify.mockRejectedValue(new Error('SMTP offline'));
    await expect(verifySmtp(config)).rejects.toThrow('SMTP offline');
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
