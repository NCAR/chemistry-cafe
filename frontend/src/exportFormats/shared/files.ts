// Helpers that make the file of a format and download it.

/** Makes a text file. */
export const textFile = (text: string, type = "text/plain") =>
  new Blob([text], { type });

/** Downloads the file in the browser. */
export const downloadBlob = (blob: Blob, fileName: string) => {
  const anchor = document.createElement("a");
  document.body.appendChild(anchor);
  let url = "";
  /* istanbul ignore if */
  if (window.URL.createObjectURL != undefined) {
    url = window.URL.createObjectURL(blob);
    anchor.href = url;
  }
  anchor.download = fileName;
  anchor.click();
  anchor.remove();
  /* istanbul ignore if */
  if (window.URL.revokeObjectURL != undefined) {
    window.URL.revokeObjectURL(url);
  }
};
