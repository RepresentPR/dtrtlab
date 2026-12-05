# QA-NOTE — PR #130 library homepage dock fix (2026-12-05)

FIXED the 390 Instagram/Shop dock covering journal links and in-form 988 links on the library homepage (English and Spanish), including the path-dependent mid-scroll miss after the dock had already hidden. The rest band is now computed from layout size and CSS bottom/right, not a mid-transition transform rect. Proof: js/library-dock.js, css/library.css, index.html, index.es.html, and scripts/library-dock.test.cjs.

READY for QA. Same proof as above: js/library-dock.js, css/library.css, index.html, index.es.html, and scripts/library-dock.test.cjs.

Not checked: a production or Pages preview of this push, a real FormSubmit send, proof-freshness / content/proof.json (Postiz is parked; the file was left as last written on 2026-11-22), merge, and deploy.
