# Build and deploy

This project targets the experimental blood-web workspace API.

1. Install Blood using https://github.com/anomalyco/blood.
2. Clone https://github.com/anomalyco/blood-web.
3. Copy main.blood, package.blood and styles.css into examples/blood-perfect/.
4. Add examples/blood-perfect to the workspace.blood members array.
5. Run:

```sh
blood check --all-errors
blood build blood_perfect.main -o target/blood-perfect-build
./target/blood-perfect-build
```

The generated site should be in target/blood-perfect-dist.

For GitHub Pages, select Settings → Pages → GitHub Actions. The repository workflow performs the build and deploy.

Newsletter: replace YOUR_EMAIL_HERE with a real address. mailto does not provide automatic subscriber storage. Configure a newsletter provider or a Blood backend before claiming automatic subscriptions.
