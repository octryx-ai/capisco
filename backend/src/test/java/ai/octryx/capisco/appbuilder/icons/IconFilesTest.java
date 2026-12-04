package ai.octryx.capisco.appbuilder.icons;

import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;

/** What the icon library takes: pictures judged by content, SVG only without anything active in it. */
class IconFilesTest {

    private static byte[] text(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }

    @Test
    void rasterPicturesAreRecognisedByTheirFirstBytes() {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
        byte[] webp = {'R', 'I', 'F', 'F', 0, 0, 0, 0, 'W', 'E', 'B', 'P'};
        assertEquals("image/png", IconFiles.check(png).type());
        assertEquals("image/webp", IconFiles.check(webp).type());
        assertEquals("image/jpeg", IconFiles.check(new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1}).type());
    }

    @Test
    void aPlainSvgIsAccepted() {
        String svg = "<?xml version=\"1.0\"?>\n<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 64 64\">"
                + "<defs><radialGradient id=\"g\"/></defs><circle r=\"5\" fill=\"url(#g)\"/><use href=\"#g\"/></svg>";
        var picture = IconFiles.check(text(svg));
        assertEquals("image/svg+xml", picture.type());
        String clean = new String(picture.bytes(), StandardCharsets.UTF_8);
        assertTrue(clean.contains("url(#g)") && clean.contains("href=\"#g\""), clean);
    }

    @Test
    void activeOrLoadingSvgContentIsRemoved() {
        String[] bad = {
            "<svg><script>alert(1)</script></svg>",
            "<svg onload=\"alert(1)\"></svg>",
            "<svg><a href=\"javascript:alert(1)\"><circle/></a></svg>",
            "<svg><image href=\"https://tracker.example/x.png\"/></svg>",
            "<svg><foreignObject><div/></foreignObject></svg>",
            "<svg><rect style=\"fill:url(https://x.example/a)\"/></svg>",
            "<svg><a><animate attributeName=\"href\" values=\"&#106;avascript:alert(1)\"/></a></svg>",
            "<svg><set attributeName=\"href\" to=\"javascript:alert(1)\"/></svg>",
            "<svg><use href=\"https://x.example/sprite.svg#a\"/><use xlink:href=\"data:image/svg+xml,x\"/></svg>",
            "<svg><style>@import url(https://x.example/a.css);</style><rect fill=\"url('https://x.example')\"/></svg>"
        };
        for (String svg : bad) {
            String clean = new String(IconFiles.check(text(svg)).bytes(), StandardCharsets.UTF_8).toLowerCase();
            for (String active : new String[]{"script", "onload", "javascript", "https:", "foreignobject", "animate",
                    "<set", "data:", "@import", "<a"}) {
                assertFalse(clean.contains(active), svg + " -> " + clean);
            }
        }
    }

    @Test
    void entitiesAndDoctypesAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> IconFiles.check(text(
                "<?xml version=\"1.0\"?><!DOCTYPE svg [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><svg>&x;</svg>")));
    }

    @Test
    void otherFilesAndOversizedOnesAreRefused() {
        assertThrows(IllegalArgumentException.class, () -> IconFiles.check(text("<html><svg></svg></html>")));
        assertThrows(IllegalArgumentException.class, () -> IconFiles.check(new byte[0]));
        byte[] big = new byte[IconFiles.MAX_BYTES + 1];
        big[0] = (byte) 0x89; big[1] = 'P'; big[2] = 'N'; big[3] = 'G'; big[4] = 0x0D; big[5] = 0x0A; big[6] = 0x1A; big[7] = 0x0A;
        assertThrows(IllegalArgumentException.class, () -> IconFiles.check(big));
    }

    @Test
    void keysAreLowercaseAndPlain() {
        assertEquals("shop-retail", IconFiles.key("  Shop-Retail "));
        assertEquals("icon.v2_alt", IconFiles.key("icon.v2_alt"));
        assertThrows(IllegalArgumentException.class, () -> IconFiles.key("../etc"));
        assertThrows(IllegalArgumentException.class, () -> IconFiles.key(""));
        assertThrows(IllegalArgumentException.class, () -> IconFiles.key("a b"));
    }
}
