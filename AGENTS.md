# ACP Field releases

For completed app updates requested by the project owner, publish automatically after the relevant checks pass, unless the owner asks to hold publication or only wants a preview.

- Keep the build identifier in index.html, the asset URLs, sw.js and the version checks in tests in sync so installed copies receive updates.
- Commit only the intended changes and push to main on the existing GitHub Pages repository. Preserve unrelated work and never force-push.
- Verify the Pages deployment for the published commit and report the build number and deployment status.
