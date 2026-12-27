#define FT_IMPLEMENTATION
#include "dither-ft-theme.hpp"

#include <cstdio>

int main() {
    ft::Config config;
    config.mode = ft::Mode::Gui;
    config.title = "Dither Press / FT";
    config.width = 920;
    config.height = 680;
    config.enable_effects = false;
    if (!ft::create_window(config) || !dither_press::install()) {
        std::fputs("Could not open the FT GUI or register Dither Press.\n", stderr);
        return 1;
    }

    char title[96] = "Night Survey";
    float inkCoverage = .58f;
    bool ready = true;
    bool useDitherTheme = true;
    ft::ProgressStyle progress;
    progress.label = "INK COVERAGE";
    progress.height = 24;
    progress.show_percent = false;

    while (ft::pump()) {
        ft::begin();
        ft::canvas("press-masthead", 152, [](ftui::Canvas& canvas, ftui::Rect r, const ftui::FrameInput&) {
            using namespace dither_press;
            const float typeWidth = r.w * .60f;
            const float artX = r.x + typeWidth;
            canvas.fill(r, ink);
            canvas.text("DITHER PRESS", {r.x + 16, r.y + 26, typeWidth - 28, 58},
                        paper, {std::clamp(typeWidth / 11.f, 19.f, 46.f), true, ftui::Align::Start, "sans-serif"});
            canvas.text("NATIVE FT", {r.x + 16, r.y + 90, typeWidth - 28, 32}, orange,
                        {14, true, ftui::Align::Start, "monospace"});
            const float artWidth = r.w - typeWidth;
            const float band = r.h / 3;
            tile(canvas, {artX, r.y, artWidth, band}, Pattern::Dots, 3, rust, paper);
            tile(canvas, {artX, r.y + band, artWidth, band}, Pattern::Diagonal, 4, orange, ink);
            tile(canvas, {artX, r.y + band * 2, artWidth, band}, Pattern::Checks, 6, ink, orange);
        });
        ft::input("JOB TITLE", title, sizeof(title));
        ft::slider_float("Coverage", &inkCoverage, 0, 1);
        ft::progress_bar(inkCoverage, progress);
        ft::checkbox("Ready to print", &ready);
        ft::row(2, [&] {
            if (!ready) ft::begin_disabled();
            if (ft::button("Preview job", ft::ColorRole::Accent)) ft::open_modal("Print preview");
            if (!ready) ft::end_disabled();
            if (ft::button(useDitherTheme ? "Switch to One Dark" : "Switch to Dither Press")) {
                useDitherTheme = !useDitherTheme;
                ft::set_deep_theme(useDitherTheme ? "dither-press" : "standard");
            }
        });
        ft::modal("Print preview", [&] {
            ft::text_wrapped(title);
            if (ft::button("Close preview")) ft::close_modal();
        });
        ft::end();
    }
}
