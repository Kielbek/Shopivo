package pl.shopivo.themes;

import java.io.StringReader;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilder;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.transform.OutputKeys;
import javax.xml.transform.Transformer;
import javax.xml.transform.TransformerFactory;
import javax.xml.transform.dom.DOMSource;
import javax.xml.transform.stream.StreamResult;
import org.w3c.dom.Attr;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NamedNodeMap;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;
import pl.shopivo.shared.error.BusinessRuleException;

/**
 * A store icon given as SVG code (pasted or from an .svg file). Only drawing is kept: a whitelist of shape, text,
 * gradient and filter elements and their presentation attributes. Scripts, event handlers, embedded HTML, external
 * links and stylesheets that load anything are removed, DOCTYPEs (entity tricks) are refused. The result is only ever
 * used as an image (data URI in {@code <img>} / {@code <link rel=icon>}), where browsers do not run scripts anyway —
 * this is the second line of defence.
 */
public final class SvgIcon {

    /** Longest accepted input and cleaned result (a favicon is small; exported logos rarely exceed a few dozen kB). */
    public static final int MAX_INPUT = 200_000;
    public static final int MAX_OUTPUT = 60_000;

    private static final Set<String> ELEMENTS = Set.of("svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline",
            "polygon", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask", "pattern", "symbol", "use", "title",
            "desc", "text", "tspan", "style", "filter", "fegaussianblur", "feoffset", "feflood", "fecomposite", "femerge",
            "femergenode", "fecolormatrix", "feblend", "fedropshadow", "femorphology");
    private static final Pattern EXTERNAL_URL = Pattern.compile("url\\(\\s*['\"]?\\s*(?!#)", Pattern.CASE_INSENSITIVE);
    private static final Pattern NUMBER = Pattern.compile("^\\s*(\\d+(?:\\.\\d+)?)\\s*(px)?\\s*$");

    private SvgIcon() {
    }

    /** The cleaned SVG markup; {@link BusinessRuleException} {@code INVALID_SVG} when it is not a usable SVG image. */
    public static String clean(String input) {
        if (input == null || input.isBlank()) throw invalid("Wklej kod SVG albo wybierz plik .svg.");
        if (input.length() > MAX_INPUT) throw invalid("Kod SVG jest za duży (najwyżej 200 kB). Uprość grafikę albo wgraj PNG.");
        Document doc;
        try {
            DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
            f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            f.setFeature("http://xml.org/sax/features/external-general-entities", false);
            f.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            f.setXIncludeAware(false);
            f.setExpandEntityReferences(false);
            f.setNamespaceAware(false);
            DocumentBuilder b = f.newDocumentBuilder();
            b.setErrorHandler(null);
            doc = b.parse(new InputSource(new StringReader(input.strip())));
        } catch (Exception e) {
            throw invalid("To nie jest poprawny kod SVG. Wklej cały kod, od <svg> do </svg>.");
        }
        Element root = doc.getDocumentElement();
        if (!"svg".equals(root.getTagName())) throw invalid("Kod musi zaczynać się od znacznika <svg>.");
        // comments and processing instructions around the root element
        for (Node n = doc.getFirstChild(), next; n != null; n = next) {
            next = n.getNextSibling();
            if (n != root) doc.removeChild(n);
        }
        sanitize(root);
        root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
        if (usesXlink(root)) root.setAttribute("xmlns:xlink", "http://www.w3.org/1999/xlink");
        // A viewBox lets the icon scale to any size (16 px tab, 180 px home screen)
        if (root.getAttribute("viewBox").isBlank()) {
            Matcher w = NUMBER.matcher(root.getAttribute("width")), h = NUMBER.matcher(root.getAttribute("height"));
            if (!w.matches() || !h.matches()) throw invalid("Brakuje atrybutu viewBox — bez niego ikona nie da się przeskalować.");
            root.setAttribute("viewBox", "0 0 " + w.group(1) + " " + h.group(1));
        }
        String out = serialize(doc).strip();
        if (out.length() > MAX_OUTPUT) throw invalid("Grafika jest za duża po oczyszczeniu (najwyżej 60 kB). Uprość ją albo wgraj PNG.");
        if (!hasDrawing(root)) throw invalid("W kodzie SVG nie ma żadnego kształtu do pokazania.");
        return out;
    }

    /** {@code data:image/svg+xml;base64,…} for an {@code <img>} or {@code <link rel=icon>}. */
    public static String dataUri(String cleanSvg) {
        return "data:image/svg+xml;base64," + Base64.getEncoder().encodeToString(cleanSvg.getBytes(StandardCharsets.UTF_8));
    }

    private static void sanitize(Element el) {
        NamedNodeMap attrs = el.getAttributes();
        List<Attr> drop = new ArrayList<>();
        for (int i = 0; i < attrs.getLength(); i++) {
            Attr a = (Attr) attrs.item(i);
            String name = a.getName().toLowerCase(Locale.ROOT);
            String value = a.getValue().toLowerCase(Locale.ROOT).replaceAll("\\s", "");
            boolean prefixed = name.contains(":") && !name.startsWith("xlink:") && !name.startsWith("xml:");
            boolean link = name.equals("href") || name.equals("xlink:href");
            if (name.startsWith("on") || prefixed || name.equals("xmlns") || name.startsWith("xmlns:")
                    || (link && !a.getValue().strip().startsWith("#"))
                    || value.contains("javascript:") || value.contains("data:") || EXTERNAL_URL.matcher(a.getValue()).find()) {
                drop.add(a);
            }
        }
        drop.forEach(el::removeAttributeNode);
        if ("style".equalsIgnoreCase(el.getTagName())) {
            String css = el.getTextContent();
            String flat = css.toLowerCase(Locale.ROOT).replaceAll("\\s", "");
            if (flat.contains("@import") || flat.contains("javascript:") || flat.contains("expression(") || EXTERNAL_URL.matcher(css).find()) {
                el.getParentNode().removeChild(el);
                return;
            }
        }
        List<Node> children = new ArrayList<>();
        for (Node n = el.getFirstChild(); n != null; n = n.getNextSibling()) children.add(n);
        for (Node n : children) {
            switch (n.getNodeType()) {
                case Node.ELEMENT_NODE -> {
                    Element child = (Element) n;
                    String tag = child.getTagName();
                    if (tag.contains(":") || !ELEMENTS.contains(tag.toLowerCase(Locale.ROOT))) {
                        el.removeChild(child);
                    } else {
                        sanitize(child);
                    }
                }
                case Node.TEXT_NODE, Node.CDATA_SECTION_NODE -> {
                }
                default -> el.removeChild(n); // comments, processing instructions
            }
        }
    }

    private static boolean usesXlink(Element el) {
        if (el.hasAttribute("xlink:href")) return true;
        for (Node n = el.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element child && usesXlink(child)) return true;
        }
        return false;
    }

    private static boolean hasDrawing(Element el) {
        for (Node n = el.getFirstChild(); n != null; n = n.getNextSibling()) {
            if (n instanceof Element child) {
                String tag = child.getTagName().toLowerCase(Locale.ROOT);
                if (Set.of("path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text", "use").contains(tag) || hasDrawing(child)) {
                    return true;
                }
            }
        }
        return false;
    }

    private static String serialize(Document doc) {
        try {
            TransformerFactory tf = TransformerFactory.newInstance();
            tf.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
            tf.setAttribute(XMLConstants.ACCESS_EXTERNAL_STYLESHEET, "");
            Transformer t = tf.newTransformer();
            t.setOutputProperty(OutputKeys.OMIT_XML_DECLARATION, "yes");
            t.setOutputProperty(OutputKeys.ENCODING, "UTF-8");
            StringWriter w = new StringWriter();
            t.transform(new DOMSource(doc), new StreamResult(w));
            return w.toString();
        } catch (Exception e) {
            throw invalid("Nie udało się przetworzyć kodu SVG.");
        }
    }

    private static BusinessRuleException invalid(String message) {
        return new BusinessRuleException("INVALID_SVG", message);
    }
}
