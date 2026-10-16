# Public source release 3.1.49

Source archive: 66 files. Public import: 59 archive files plus .gitignore and this note.

Not published: tools/hak_muon.json (operational ledger), six renderer-src/hd_*.jpg screenshots (actual stock and borrowing figures). Embedded copies of these screenshots were removed from src/renderer/index.html; the build script handles omitted images.

Certificate fixtures were reduced to parser test fields and company/contact details removed; vessel names and certificate identifiers were replaced consistently in tests. Numeric parser regression examples remain. Business findings and numeric operational prose in tools/report.py were removed.

The auxiliary tools require private local input files; these are intentionally not distributed. No credentials were found by the pattern scan.
