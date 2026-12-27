#pragma once

#include <ft.hpp>
#include <algorithm>
#include <array>
#include <cmath>
#include <vector>

namespace dither_press {

inline constexpr ftui::Color ink{25.f / 255, 24.f / 255, 21.f / 255, 1};
inline constexpr ftui::Color paper{244.f / 255, 237.f / 255, 218.f / 255, 1};
inline constexpr ftui::Color rust{148.f / 255, 56.f / 255, 35.f / 255, 1};
inline constexpr ftui::Color orange{238.f / 255, 101.f / 255, 60.f / 255, 1};
inline constexpr ftui::Color disabledPaper{.87f, .83f, .74f, 1};

enum class Pattern { Checks, Bars, Diagonal, Dots };

inline void tile(ftui::Canvas& canvas, ftui::Rect area, Pattern pattern, int density,
                 ftui::Color base, ftui::Color mark, float pixelSize = 2.f) {
    if (area.w <= 0 || area.h <= 0) return;
    // Four rows of 8×8 swatches with nine coverages per row.
    static const auto atlas = [] {
        std::array<std::array<std::array<bool, 64>, 9>, 4> result{};
        constexpr int phases[]{0, 4, 2, 6, 1, 5, 3, 7};
        for (int family = 0; family < 4; ++family) {
            std::array<int, 64> order{};
            for (int i = 0; i < 64; ++i) order[i] = i;
            const auto score = [&](int index) {
                const int x = index % 8;
                const int y = index / 8;
                switch (static_cast<Pattern>(family)) {
                case Pattern::Checks: return (((x / 2 + y / 2) % 2) * 8) + phases[(x + 2 * y) % 8];
                case Pattern::Bars: return phases[y];
                case Pattern::Diagonal: return phases[(x + y) % 8];
                case Pattern::Dots: {
                    const int dx = 2 * (x % 4) - 3;
                    const int dy = 2 * (y % 4) - 3;
                    return dx * dx + dy * dy;
                }
                }
                return 0;
            };
            std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return score(a) < score(b); });
            for (int level = 1; level <= 8; ++level)
                for (int rank = 0; rank < level * 8; ++rank)
                    result[family][level][order[rank]] = true;
        }
        return result;
    }();

    const auto width = static_cast<int>(std::ceil(area.w / pixelSize));
    const auto height = static_cast<int>(std::ceil(area.h / pixelSize));
    const auto bgra = [](ftui::Color color) {
        return std::array<unsigned char, 4>{
            static_cast<unsigned char>(std::lround(color.b * 255)),
            static_cast<unsigned char>(std::lround(color.g * 255)),
            static_cast<unsigned char>(std::lround(color.r * 255)), 255};
    };
    const auto background = bgra(base);
    const auto foreground = bgra(mark);
    const auto& mask = atlas[static_cast<unsigned>(pattern)][std::clamp(density, 0, 8)];
    std::vector<unsigned char> pixels(static_cast<std::size_t>(width) * height * 4);
    for (int y = 0; y < height; ++y) {
        for (int x = 0; x < width; ++x) {
            const auto& color = mask[(y % 8) * 8 + x % 8] ? foreground : background;
            std::copy(color.begin(), color.end(), pixels.data() + (static_cast<std::size_t>(y) * width + x) * 4);
        }
    }
    canvas.clipped(area, [&](ftui::Canvas& layer) {
        layer.pixels(pixels.data(), width, height, width * 4,
                     {area.x, area.y, width * pixelSize, height * pixelSize});
    });
}

inline ftui::Rect inset(ftui::Rect r, float amount) {
    return {r.x + amount, r.y + amount, std::max(0.f, r.w - amount * 2), std::max(0.f, r.h - amount * 2)};
}

inline ft::Style style() {
    auto theme = ft::one_dark_style();
    theme.background = paper;
    theme.panel = paper;
    theme.text = ink;
    theme.text_dim = {.30f, .24f, .19f, 1};
    theme.border = ink;
    theme.button = paper;
    theme.button_hover = orange;
    theme.button_active = orange;
    theme.input_bg = paper;
    theme.input_focus = rust;
    theme.accent = orange;
    theme.warning = orange;
    theme.success = rust;
    theme.font_family = "monospace";
    theme.font_size = 16;
    theme.window_padding = 24;
    theme.item_spacing = 10;
    theme.item_height = 44;
    theme.rounding = 0;
    theme.border_width = 2;

    auto painter = std::make_shared<ft::NativeThemePainter>();
    painter->chrome = [](ftui::Canvas& canvas, const ft::ThemeChrome& item) {
        const auto r = item.bounds;
        const auto field = item.pending;
        const auto pressed = item.enabled && item.active > .35f;
        const auto focused = item.enabled && item.focus > .35f;
        const auto hot = item.enabled && item.hover > .18f;
        const auto base = item.enabled ? item.fill : disabledPaper;
        canvas.fill(r, base);
        if (r.w >= 24 && r.h >= 24) {
            if (field) {
                tile(canvas, {r.x + 2, r.y + r.h - 5, r.w - 4, 3},
                     Pattern::Bars, focused ? 6 : 3, base, rust, 1);
            } else {
                const float rail = pressed ? 7.f : 4.f;
                tile(canvas, {r.x + r.w - rail - 2, r.y + 2, rail, r.h - 4},
                     item.enabled ? Pattern::Diagonal : Pattern::Dots,
                     pressed ? 8 : hot ? 5 : 3, base, focused ? rust : ink, 1);
            }
        }
        canvas.stroke(inset(r, 1), focused ? rust : ink, focused ? 3 : 2);
        return true;
    };
    painter->fill = [](ftui::Canvas& canvas, ftui::Rect r, float, ftui::Color fill) {
        if (r.w <= 0 || r.h <= 0) return false;
        canvas.fill(r, fill);
        return true;
    };
    painter->frame = [](ftui::Canvas& canvas, ftui::Rect r, float, float width, ftui::Color color) {
        if (r.w <= 0 || r.h <= 0) return false;
        canvas.stroke(r, color, width);
        return true;
    };
    painter->progress = [](ftui::Canvas& canvas, ftui::Rect r, float fraction, ftui::Color fill) {
        canvas.fill(r, paper);
        const auto well = inset(r, 2);
        auto printed = well;
        printed.w *= fraction;
        tile(canvas, printed, Pattern::Diagonal, 4, fill, ink);
        const float edge = std::min(3.f, printed.w);
        if (edge > 0)
            canvas.fill({printed.x + printed.w - edge, printed.y, edge, printed.h}, rust);
        canvas.stroke(inset(r, 1), ink, 2);
        return true;
    };
    painter->button_text = [](ftui::Color fill, ftui::Color) {
        const float brightness = fill.r * .2126f + fill.g * .7152f + fill.b * .0722f;
        return brightness < .42f ? paper : ink;
    };
    theme.native_painter = std::move(painter);
    return theme;
}

inline bool install() {
    return ft::register_deep_theme("dither-press", style()) && ft::set_deep_theme("dither-press");
}

} // namespace dither_press
