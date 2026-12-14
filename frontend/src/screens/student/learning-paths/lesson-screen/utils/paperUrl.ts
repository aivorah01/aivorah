// Previous Year Papers live in the public GitHub repo aivorah01/indian-curriculum-papers. raw.githubusercontent.com
// sends them as a download (application/octet-stream, X-Frame-Options: deny), so the website could not show them.
// The learning-paths service re-serves a repo file as an inline PDF at /papers/pdf?path=..., which the browser's own
// PDF viewer can show in the page.
import LEARNING_PATHS_SERVER_URL from '../../../../../config/learningPathsServerUrl';

export const PAPERS_REPO_RAW = 'https://raw.githubusercontent.com/aivorah01/indian-curriculum-papers/main/';

function repoPath(pdfUrl: string): string | null {
  if (!pdfUrl.startsWith(PAPERS_REPO_RAW)) return null;
  try {
    return decodeURIComponent(pdfUrl.slice(PAPERS_REPO_RAW.length));
  } catch {
    return null;
  }
}

// The URL to show or open on the website: the service's inline copy for papers-repo files, else the URL as given.
export function paperInlineUrl(pdfUrl: string, base: string = LEARNING_PATHS_SERVER_URL): string {
  const path = repoPath(pdfUrl);
  return path ? `${base}/papers/pdf?path=${encodeURIComponent(path)}` : pdfUrl;
}

// Phones: the Android WebView cannot draw a PDF itself, so it shows Google's viewer of the file.
export function paperNativeViewerUrl(pdfUrl: string): string {
  return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(pdfUrl)}`;
}
