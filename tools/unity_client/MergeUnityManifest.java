import com.android.aapt.Resources.XmlElement;
import com.android.aapt.Resources.XmlNode;
import java.nio.file.Files;
import java.nio.file.Path;

/** Append the two compiled Breakwater activity declarations to the existing application. */
public final class MergeUnityManifest {
    private static int applicationIndex(XmlElement manifest) {
        for (int i = 0; i < manifest.getChildCount(); i++) {
            if (manifest.getChild(i).getElement().getName().equals("application")) return i;
        }
        throw new IllegalArgumentException("Manifest has no application element");
    }

    public static void main(String[] args) throws Exception {
        XmlNode.Builder original = XmlNode.parseFrom(Files.readAllBytes(Path.of(args[0]))).toBuilder();
        XmlElement.Builder manifest = original.getElementBuilder();
        XmlElement.Builder app = manifest.getChildBuilder(applicationIndex(manifest.build())).getElementBuilder();
        XmlElement overlay = XmlNode.parseFrom(Files.readAllBytes(Path.of(args[1]))).getElement();
        XmlElement additions = overlay.getChild(applicationIndex(overlay)).getElement();
        int count = 0;
        for (XmlNode activity : additions.getChildList()) {
            if (!activity.hasElement() && activity.getText().trim().isEmpty()) continue;
            if (!activity.getElement().getName().equals("activity")) {
                throw new IllegalArgumentException("Unexpected overlay element");
            }
            app.addChild(activity);
            count++;
        }
        if (count != 2) throw new IllegalArgumentException("Expected two offline activities, found " + count);
        Files.write(Path.of(args[2]), original.build().toByteArray());
    }
}
