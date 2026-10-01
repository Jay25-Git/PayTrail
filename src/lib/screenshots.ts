import { createClient } from "@/lib/supabase/client";
import { istYearMonth } from "@/lib/date";
import { sha256Hex } from "@/lib/hash";
import { compressImage } from "@/lib/image";
import { NETWORK_MESSAGE, OFFLINE_MESSAGE, isOffline } from "@/lib/errors";
import { isTransientError, withRetry } from "@/lib/retry";

const BUCKET = "screenshots";

export type UploadedScreenshot = { path: string; hash: string };

/**
 * Compresses and uploads a screenshot to the private bucket at
 * {business_id}/{yyyy}/{mm}/{uuid}.jpg (IST year and month of the payment).
 */
export async function uploadScreenshot(
  businessId: string,
  file: File,
  paidAt: string | Date,
): Promise<UploadedScreenshot> {
  if (isOffline()) throw new Error(OFFLINE_MESSAGE);

  const blob = await compressImage(file);
  const hash = await sha256Hex(blob);
  const { yyyy, mm } = istYearMonth(paidAt);
  const path = `${businessId}/${yyyy}/${mm}/${crypto.randomUUID()}.jpg`;

  const supabase = createClient();
  try {
    // The path is a fresh uuid, so repeating the upload is safe: upsert avoids an
    // "already exists" error if an earlier attempt landed but its response was lost.
    await withRetry(
      async () => {
        const { error } = await supabase.storage
          .from(BUCKET)
          .upload(path, blob, { contentType: "image/jpeg", upsert: true });
        if (error) throw error;
      },
      { attempts: 3, baseDelayMs: 700, shouldRetry: isTransientError },
    );
  } catch (error) {
    throw new Error(
      isTransientError(error)
        ? NETWORK_MESSAGE
        : "The screenshot could not be uploaded. Try a different image.",
    );
  }
  return { path, hash };
}

/** Best-effort cleanup of an uploaded file whose record failed to save. */
export async function removeScreenshot(path: string): Promise<void> {
  const supabase = createClient();
  await supabase.storage.from(BUCKET).remove([path]);
}

/** Short-lived signed URL (default 5 minutes) for a private screenshot. */
export async function getSignedScreenshotUrl(path: string, expiresInSeconds = 300): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresInSeconds);
  if (error || !data) throw new Error("Could not load the screenshot");
  return data.signedUrl;
}
