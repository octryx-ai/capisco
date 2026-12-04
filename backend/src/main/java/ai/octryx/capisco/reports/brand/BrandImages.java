package ai.octryx.capisco.reports.brand;

import ai.octryx.capisco.security.SvgAllowList;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Element;
import org.jsoup.parser.Parser;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Logos of a report design: PNG or SVG, judged by content, with size caps.
 * An SVG is rebuilt by {@link SvgAllowList}; a DOCTYPE or entity refuses the file.
 */
public final class BrandImages {

    public static final long MAX_PNG_BYTES = 1024L * 1024;
    public static final long MAX_SVG_BYTES = 512L * 1024;
    public static final int MAX_PIXELS = 4000;

    /** A checked image: the bytes to store and what is known about them. */
    public record Checked(byte[] bytes, String contentType, Integer width, Integer height) {
    }

    /** The upload cannot be used (HTTP 400, report.brand.logoInvalid). */
    public static final class Invalid extends RuntimeException {
        public Invalid(String message) {
            super(message);
        }
    }

    private static final Pattern LENGTH = Pattern.compile("\\s*([0-9]+(?:\\.[0-9]+)?)\\s*(px)?\\s*");

    private BrandImages() {
    }

    /** Checks an upload; PNG and SVG only. */
    public static Checked check(byte[] bytes, String claimedType) {
        if (bytes == null || bytes.length == 0) throw new Invalid("The file is empty");
        if (isPng(bytes)) return png(bytes);
        String claimed = claimedType == null ? "" : claimedType.toLowerCase(Locale.ROOT);
        if (claimed.contains("svg") || looksLikeSvg(bytes)) return svg(bytes);
        throw new Invalid("Only PNG or SVG logos are allowed");
    }

    static boolean isPng(byte[] b) {
        int[] sig = {0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};
        if (b.length < 24) return false;
        for (int i = 0; i < sig.length; i++) if ((b[i] & 0xFF) != sig[i]) return false;
        return true;
    }

    private static boolean looksLikeSvg(byte[] b) {
        String head = new String(b, 0, Math.min(b.length, 2048), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
        return head.contains("<svg");
    }

    static Checked png(byte[] b) {
        if (b.length > MAX_PNG_BYTES) throw new Invalid("A PNG logo may be at most 1 MB");
        // IHDR is the first chunk: length(4) "IHDR"(4) width(4) height(4)
        if (b[12] != 'I' || b[13] != 'H' || b[14] != 'D' || b[15] != 'R') throw new Invalid("The PNG has no image header");
        int width = readInt(b, 16);
        int height = readInt(b, 20);
        if (width <= 0 || height <= 0 || width > MAX_PIXELS || height > MAX_PIXELS) {
            throw new Invalid("A logo may be at most " + MAX_PIXELS + " x " + MAX_PIXELS + " pixels");
        }
        return new Checked(b, "image/png", width, height);
    }

    private static int readInt(byte[] b, int at) {
        return ((b[at] & 0xFF) << 24) | ((b[at + 1] & 0xFF) << 16) | ((b[at + 2] & 0xFF) << 8) | (b[at + 3] & 0xFF);
    }

    static Checked svg(byte[] b) {
        if (b.length > MAX_SVG_BYTES) throw new Invalid("An SVG logo may be at most 512 KB");
        String text = new String(b, StandardCharsets.UTF_8);
        String clean = sanitizeSvg(text);
        Element root = Jsoup.parse(clean, "", Parser.xmlParser()).selectFirst("svg");
        Integer width = dimension(root, "width", 2);
        Integer height = dimension(root, "height", 3);
        if ((width != null && width > MAX_PIXELS) || (height != null && height > MAX_PIXELS)) {
            throw new Invalid("A logo may be at most " + MAX_PIXELS + " x " + MAX_PIXELS + " pixels");
        }
        return new Checked(clean.getBytes(StandardCharsets.UTF_8), "image/svg+xml", width, height);
    }

    /** The cleaned SVG text; throws {@link Invalid} for a file that is no SVG or declares a DOCTYPE/entities. */
    public static String sanitizeSvg(String text) {
        try {
            return SvgAllowList.clean(text);
        } catch (IllegalArgumentException e) {
            throw new Invalid(e.getMessage());
        }
    }

    /** width/height from the attribute (unitless or px), else from the viewBox; null when unknown. */
    private static Integer dimension(Element svg, String attr, int viewBoxIndex) {
        if (svg == null) return null;
        Matcher m = LENGTH.matcher(svg.attr(attr));
        if (m.matches()) return (int) Math.round(Double.parseDouble(m.group(1)));
        String[] vb = svg.attr("viewBox").trim().split("[\\s,]+");
        if (vb.length == 4) {
            try {
                return (int) Math.round(Double.parseDouble(vb[viewBoxIndex]));
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }
}
