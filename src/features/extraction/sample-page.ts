/** A small made-up page for trying rules in the preview. Not a real business. */
export const SAMPLE_PAGE_URL = 'https://acme.example/contact'

export const SAMPLE_PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
  <title>Acme Realty | Contact</title>
  <meta name="description" content="Family-run estate agents in Lahore.">
  <script type="application/ld+json">
    {"@context":"https://schema.org","@type":"RealEstateAgent","name":"Acme Realty",
     "url":"https://acme.example/","address":{"@type":"PostalAddress","addressLocality":"Lahore","addressCountry":"PK"},
     "sameAs":["https://www.facebook.com/acmerealty"]}
  </script>
</head>
<body>
  <h1>Contact Acme Realty</h1>
  <p class="email"><a href="mailto:info@acme.example">info@acme.example</a></p>
  <p class="phone"><a href="tel:+924235550100">+92 42 3555 0100</a></p>
  <address class="location">12 Main Boulevard, Lahore</address>
  <a href="https://www.linkedin.com/company/acme-realty/">LinkedIn</a>
  <script>window.thisNeverRuns = true</script>
</body>
</html>
`
