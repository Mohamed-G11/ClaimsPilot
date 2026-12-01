"""Laptop and phone screenshots of every screen of the customer web app.

Usage (the Docker stack must be running and ready):
    pip install playwright==1.65.2 && python -m playwright install chromium   # once
    python -m mlops.webapp_screenshots [--url http://localhost:8000/app/] [--photo <jpg>]

Saves <screen>-phone.png (390 x 844, mobile, touch) and <screen>-laptop.png (1440 x 900)
in docs/screenshots/web-app/. ONE claim is sent for real, by the phone run: it goes
through the API and the agents. The laptop run gets the same answer replayed in the
browser. Also simulated in the browser only (route interception, nothing changes on the
server): "Préparation du système…" (/ready answers 503) and the photo-type error (a PDF
is added).
"""
import argparse
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[1]
OUT = REPO / "docs/screenshots/web-app"
PHOTO = (REPO / "data/vision/car_dent_scratch_split/test/images/"
         "back_light-1---92-_jpg.rf.2883d651ea3c3807b5c2f61b3695946b.jpg")
TEXT = ("En sortant d'une place de parking, j'ai heurté un poteau en béton. "
        "Le pare-chocs avant est enfoncé.")
VIEWPORTS = {
    "phone": {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True,
              "device_scale_factor": 1, "locale": "fr-FR"},
    "laptop": {"viewport": {"width": 1440, "height": 900}, "device_scale_factor": 1,
               "locale": "fr-FR"},
}


def shot(page, size: str, name: str, full_page: bool = False) -> None:
    page.mouse.move(0, 0)                           # no hover style in the picture
    page.wait_for_timeout(300)                      # let CSS transitions end
    path = OUT / f"{name}-{size}.png"
    page.screenshot(path=str(path), full_page=full_page)
    print("saved", path.relative_to(REPO))


def run_screens(browser, size: str, url: str, photo: Path, answer: str | None) -> str:
    """Screenshot every screen at one size; return the API answer of the claim.

    With ``answer=None`` the claim is really sent; otherwise that answer is replayed.
    """
    page = browser.new_context(**VIEWPORTS[size]).new_page()
    held = []                                       # replayed upload, answered later
    if answer is not None:
        page.route("**/claims/upload", lambda route: held.append(route))

    page.goto(url)
    page.wait_for_selector("text=Nouvelle déclaration")
    shot(page, size, "01-accueil")

    page.click("text=Nouvelle déclaration")
    page.click("#insurers >> text=AXA")
    page.click("#formulas >> text=Tous risques")
    shot(page, size, "02-contrat")

    page.click("#contract-next")
    page.set_input_files("#gallery-input", {"name": "document.pdf",
                                            "mimeType": "application/pdf",
                                            "buffer": b"%PDF-1.7"})
    shot(page, size, "03b-photos-erreur")
    page.set_input_files("#gallery-input", str(photo))
    page.wait_for_selector("#previews img")
    shot(page, size, "03-photos")

    page.click("#photos-next")
    page.fill("#text", TEXT)
    shot(page, size, "04-description")

    start = time.time()
    if answer is None:
        with page.expect_response("**/claims/upload", timeout=600_000) as upload:
            page.click("#send")
            page.wait_for_selector("#steps li.done", timeout=60_000)
            shot(page, size, "05-envoi")
        answer = upload.value.text()
        print(f"real claim answered in {time.time() - start:.1f} s")
    else:
        page.click("#send")
        page.wait_for_selector("#steps li.done", timeout=60_000)
        shot(page, size, "05-envoi")
        held[0].fulfill(status=200, content_type="application/json", body=answer)
    page.wait_for_url("**/app/#/resultat/*", timeout=600_000)
    page.wait_for_selector(".badge")
    print(size, "result:", page.inner_text(".badge").replace(chr(10), " | "))
    shot(page, size, "06-resultat", full_page=True)

    page.goto(url + "#/declarations")
    page.wait_for_selector("#history a")
    shot(page, size, "07-declarations")
    page.click("#history a >> nth=0")
    page.wait_for_selector(".badge")
    shot(page, size, "08-resultat-depuis-historique")

    # Simulated in this browser only: the API is still warming up.
    waiting = browser.new_context(**VIEWPORTS[size]).new_page()
    waiting.route("**/ready", lambda route: route.fulfill(
        status=503, content_type="application/json",
        body='{"ready": false, "warmup": {"llm": "running"}, "failed": []}'))
    waiting.goto(url + "#/contrat")
    waiting.click("#insurers >> text=SANLAM")
    waiting.click("#formulas >> text=Au tiers")
    waiting.click("#contract-next")
    waiting.set_input_files("#gallery-input", str(photo))
    waiting.click("#photos-next")
    waiting.fill("#text", TEXT)
    waiting.click("#send")
    waiting.wait_for_selector("text=Préparation du système…")
    shot(waiting, size, "05b-envoi-preparation")
    return answer


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default="http://localhost:8000/app/")
    parser.add_argument("--photo", type=Path, default=PHOTO)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch()
        answer = run_screens(browser, "phone", args.url, args.photo, answer=None)
        run_screens(browser, "laptop", args.url, args.photo, answer=answer)
        browser.close()


if __name__ == "__main__":
    main()
