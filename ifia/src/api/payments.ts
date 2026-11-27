import { ensureAuthSession } from './cloudSync';
import { isSupabaseConfigured, supabase } from './supabase';

export type PaymentMethod = 'telebirr' | 'cbe';

export interface ReceiptSubmissionInput {
  imageUri: string;
  base64?: string | null;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  amountLabel: string;
  userLabel: string;
}

export interface ReceiptSubmissionResult {
  success: boolean;
  storedRemotely: boolean;
  message: string;
  receiptPath?: string;
}

const RECEIPT_BUCKET = 'payment-receipts';
const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToUint8Array(rawBase64: string): Uint8Array {
  const stripped = rawBase64.includes(',')
    ? rawBase64.slice(rawBase64.indexOf(',') + 1)
    : rawBase64;

  const cleaned = stripped.replace(/[^A-Za-z0-9+/=]/g, '');
  if (cleaned.length === 0) return new Uint8Array(0);

  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  const byteLength = Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
  const bytes = new Uint8Array(byteLength);

  let byteIndex = 0;
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(cleaned[i]);
    const c2 = BASE64_CHARS.indexOf(cleaned[i + 1]);
    const c3 = BASE64_CHARS.indexOf(cleaned[i + 2]);
    const c4 = BASE64_CHARS.indexOf(cleaned[i + 3]);

    const chunk =
      ((c1 & 63) << 18) |
      ((c2 & 63) << 12) |
      ((Math.max(0, c3) & 63) << 6) |
      (Math.max(0, c4) & 63);

    if (byteIndex < byteLength) bytes[byteIndex++] = (chunk >> 16) & 255;
    if (byteIndex < byteLength) bytes[byteIndex++] = (chunk >> 8) & 255;
    if (byteIndex < byteLength) bytes[byteIndex++] = chunk & 255;
  }

  return bytes;
}

export async function submitPaymentReceipt(
  input: ReceiptSubmissionInput
): Promise<ReceiptSubmissionResult> {
  const cleanRef = input.transactionRef.trim();
  if (cleanRef.length < 4) {
    return {
      success: false,
      storedRemotely: false,
      message: 'Enter a valid Telebirr or CBE transaction reference ID.',
    };
  }

  if (!isSupabaseConfigured) {
    return {
      success: true,
      storedRemotely: false,
      message:
        'Receipt queued locally in demo mode. Add your Supabase keys in .env to sync live.',
    };
  }

  if (!input.base64) {
    return {
      success: false,
      storedRemotely: false,
      message: 'Could not read image data. Please re-select the receipt screenshot.',
    };
  }

  const fileBytes = base64ToUint8Array(input.base64);
  if (fileBytes.length === 0) {
    return {
      success: false,
      storedRemotely: false,
      message: 'Selected image appears empty. Please pick a valid screenshot.',
    };
  }

  try {
    const userId = await ensureAuthSession();
    if (!userId) {
      throw new Error(
        'Could not establish a secure session. Ensure Anonymous Sign-Ins are enabled in Supabase.'
      );
    }

    const timestamp = Date.now();
    const safeRef = cleanRef.replace(/[^a-zA-Z0-9_-]/g, '');
    // First folder segment MUST equal auth.uid() to pass Storage RLS
    const filePath = `${userId}/${input.paymentMethod}_${safeRef}_${timestamp}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(RECEIPT_BUCKET)
      .upload(filePath, fileBytes, {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Storage upload failed: ${uploadError.message}`);
    }

    const { error: dbError } = await supabase.from('payment_submissions').insert({
      user_id: userId,
      user_label: input.userLabel.trim() || 'Executive Member',
      payment_method: input.paymentMethod,
      transaction_ref: cleanRef,
      amount_label: input.amountLabel,
      receipt_path: filePath,
      status: 'pending',
    });

    if (dbError) {
      throw new Error(`Receipt uploaded, but database insert failed: ${dbError.message}`);
    }

    return {
      success: true,
      storedRemotely: true,
      receiptPath: filePath,
      message:
        'Receipt uploaded securely. Your Premium status will activate automatically once reviewed.',
    };
  } catch (error) {
    const msg =
      error instanceof Error
        ? error.message
        : 'Upload failed. Please check your connection and retry.';
    return {
      success: false,
      storedRemotely: false,
      message: msg,
    };
  }
}