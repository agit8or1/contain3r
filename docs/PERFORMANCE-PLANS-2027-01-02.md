# Making the build plans: before and after (2027-01-02)

Default parts without the 3D pictures, Chromium with software graphics on the development machine, one run each, caches
warm from the check before the export. "Longest hold" is the longest time in which the page could not react.

| Sample | Containers | Before: total | Before: longest hold | After: total | After: longest hold |
|---|---|---|---|---|---|
| Garden studio | 1 | 1.7 s | 0.69 s | 2.7 s | 0.24 s |
| Two-bedroom | 2 | 2.3 s | 1.01 s | 3.4 s | 0.29 s |
| Courtyard | 2 | 2.3 s | 1.13 s | 3.8 s | 0.29 s |
| Four-bedroom ranch | 5 | 3.9 s | 2.33 s | 5.2 s | 0.35 s |
| Family, four bedrooms | 6 | 3.8 s | 2.13 s | 5.2 s | 0.40 s |

What changed: the drawings are laid out by the worker, and the file is written one section at a time. The whole takes 1.0 to
1.4 s longer, because the worker starts without what the page already remembers. With the 3D pictures the first picture still holds
the page (about 8 s for the two-bedroom sample without a graphics card, before this change; not measured after it): WebGL
draws on the page. Between pictures the page reacts and the work can be stopped.
