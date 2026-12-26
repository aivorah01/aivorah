"""Splits the CBSE Class 6 handbook "Computational Thinking and Artificial Intelligence" into its 14 chapter PDFs.

CBSE publishes it as one file:
https://cbseacademic.nic.in/web_material/CurriculumMain27/CTAI_Pri6SH_2026-27.pdf

    pip install pypdf
    python scripts/split-ctai-handbook.py CTAI_Pri6SH_2026-27.pdf <output folder>

Then: node scripts/upload-missing-books.cjs --grades 6 --from <output folder> --write
"""
import sys
from pathlib import Path

from pypdf import PdfReader, PdfWriter

# First and last PDF page of each chapter: Part 1 (computational thinking) is 1-10, Part 2 (AI) is 11-14.
CHAPTERS = [(12, 14), (15, 17), (18, 20), (21, 25), (26, 30), (31, 34), (35, 36),
            (37, 40), (41, 44), (45, 47), (49, 60), (61, 70), (71, 76), (77, 83)]


def main(source, out):
    reader = PdfReader(source)
    if len(reader.pages) != 84:
        sys.exit(f"Expected the 84-page first edition, found {len(reader.pages)} pages. Check the page ranges.")
    Path(out).mkdir(parents=True, exist_ok=True)
    for number, (first, last) in enumerate(CHAPTERS, 1):
        writer = PdfWriter()
        for page in range(first - 1, last):
            writer.add_page(reader.pages[page])
        writer.compress_identical_objects()
        writer.write(str(Path(out) / f"f6ct1{number:02d}.pdf"))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
