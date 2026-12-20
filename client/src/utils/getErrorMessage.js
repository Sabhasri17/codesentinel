// Turns an Axios error into a short message a user can understand
export function getErrorMessage(error) {
  const data = error.response?.data;

  if (data?.errors?.length) {
    return data.errors.map((item) => item.message).join(". ");
  }

  if (data?.message) {
    return data.message;
  }

  if (!error.response) {
    return "Cannot reach the server. Please check that the backend is running.";
  }

  return "Something went wrong. Please try again.";
}

// When a file download fails, the answer arrives as a Blob (a file).
// This reads the message that is inside it.
export async function getDownloadErrorMessage(error) {
  const data = error.response?.data;

  if (typeof Blob !== "undefined" && data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      return getErrorMessage({ response: { data: parsed } });
    } catch {
      // The answer was not JSON, so we use the general message below
    }
  }

  return getErrorMessage(error);
}