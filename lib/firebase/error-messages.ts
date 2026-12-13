export type FirebaseErrorContext = "auth" | "onboarding" | "storage" | "callable";

function getErrorCode(error: unknown): string {
  if (typeof error === "object" && error && "code" in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.trim()) return code.trim().toLowerCase();
  }
  if (typeof error === "object" && error && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message.trim().toLowerCase();
  }
  return "";
}

function getErrorMessageText(error: unknown): string {
  if (typeof error === "object" && error && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return "";
}

export function mapFirebaseErrorMessage(error: unknown, context: FirebaseErrorContext): string {
  const code = getErrorCode(error);
  const message = getErrorMessageText(error);

  if (code === "internal" || code.includes("internal")) {
    return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
  }

  if (context === "auth") {
    if (code.includes("auth/invalid-email") || code.includes("invalid-email")) {
      return "The email address looks invalid. Please check it and try again.";
    }
    if (code.includes("auth/email-already-in-use") || code.includes("email-already-in-use")) {
      return "An account with this email already exists. Please sign in or choose another email.";
    }
    if (code.includes("auth/weak-password") || code.includes("weak-password")) {
      return "Choose a stronger password with at least 8 characters.";
    }
    if (
      code.includes("auth/wrong-password") ||
      code.includes("auth/user-not-found") ||
      code.includes("wrong-password") ||
      code.includes("user-not-found") ||
      code.includes("invalid-credential")
    ) {
      return "We could not find a matching account. Please check your email and password.";
    }
    if (code.includes("auth/network-request-failed") || code.includes("network-request-failed")) {
      return "We could not reach the sign-in service. Please check your connection and try again.";
    }
    if (code.includes("internal") || code.includes("system") || code.includes("server")) {
      return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
    }
    if (code.includes("auth/too-many-requests") || code.includes("too-many-requests")) {
      return "Too many sign-in attempts. Please wait a minute and try again.";
    }
    if (code.includes("auth/user-disabled") || code.includes("user-disabled")) {
      return "This account has been disabled. Please contact support.";
    }
    if (code.includes("auth/requires-recent-login") || code.includes("requires-recent-login")) {
      return "Please sign out and back in, then try again.";
    }
    return "We could not complete this account action. Please review the details and try again.";
  }

  if (context === "storage") {
    if (code.includes("storage/unauthorized") || code.includes("unauthorized")) {
      return "Your upload permission expired. Please sign in again and try the file upload.";
    }
    if (code.includes("storage/object-not-found") || code.includes("object-not-found")) {
      return "One uploaded file could not be found. Please re-upload it and try again.";
    }
    if (code.includes("storage/retry-limit-exceeded") || code.includes("retry-limit-exceeded")) {
      return "The upload timed out. Please check your connection and try again.";
    }
    if (code.includes("internal") || code.includes("system") || code.includes("server")) {
      return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
    }
    if (
      code.includes("storage/invalid-format") ||
      code.includes("storage/invalid-type") ||
      code.includes("invalid-type") ||
      code.includes("invalid-format") ||
      code.includes("file-type")
    ) {
      return "Please upload a JPG, PNG, or PDF file for verification.";
    }
    if (
      code.includes("file-too-large") ||
      code.includes("quota-exceeded") ||
      code.includes("too-large")
    ) {
      return "One file is too large. Please keep each upload under 10 MB.";
    }
    return "We could not upload one of the verification files. Please review the file and try again.";
  }

  if (context === "onboarding" || context === "callable") {
    if (code.includes("unauthenticated") || code.includes("auth/unauthenticated")) {
      return "Your session has expired. Please sign in again and resubmit your details.";
    }
    if (code.includes("permission-denied") || code.includes("forbidden")) {
      return "Your account is not allowed to submit onboarding details. Please sign in with the correct role.";
    }
    if (code.includes("invalid-argument") || code.includes("failed-precondition")) {
      if (message) return message;
      return "Please check all required details and files before submitting your verification.";
    }
    if (code.includes("internal") || code.includes("system") || code.includes("server")) {
      return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
    }
    if (
      code.includes("network-request-failed") ||
      code.includes("network") ||
      code.includes("fetch")
    ) {
      return "We could not reach the verification service. Please try again in a moment.";
    }
    if (code.includes("internal") || code.includes("system") || code.includes("server")) {
      return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
    }
    if (code.includes("not-found")) {
      return "A required profile record is missing. Please sign in again and try once more.";
    }
    if (code.includes("internal") || code.includes("system") || code.includes("server")) {
      return "We’re having a temporary system issue on our side. Please try again in a few minutes.";
    }
    if (
      message.toLowerCase().includes("sign in is required") ||
      message.toLowerCase().includes("unauthenticated")
    ) {
      return "Your session has expired. Please sign in again and resubmit your details.";
    }
    return "We could not submit your verification details. Please review the required information and files, then try again.";
  }

  return "Something went wrong. Please try again.";
}
