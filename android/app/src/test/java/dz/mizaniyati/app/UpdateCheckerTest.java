package dz.mizaniyati.app;

import org.junit.Test;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class UpdateCheckerTest {

    @Test
    public void numericTagsAreComparedWithVersionCode() {
        assertTrue(UpdateChecker.isNewerRelease("v42", 41, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("v41", 41, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("42", 42, "3.1.0"));
    }

    @Test
    public void semanticTagsAreComparedWithVersionName() {
        assertTrue(UpdateChecker.isNewerRelease("v3.1.1", 41, "3.1.0"));
        assertTrue(UpdateChecker.isNewerRelease("3.2", 41, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("v3.1.0", 41, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("v3.0.9", 41, "3.1.0"));
    }

    @Test
    public void combinedAndBuildMetadataTagsAreSupported() {
        assertTrue(UpdateChecker.isNewerRelease("v42-3.1.0", 41, "3.1.0"));
        assertTrue(UpdateChecker.isNewerRelease("v41-3.1.1", 41, "3.1.0"));
        assertTrue(UpdateChecker.isNewerRelease("v3.1.0+42", 41, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("v3.1.0+41", 41, "3.1.0"));
    }

    @Test
    public void rollingOrInvalidTagsDoNotTriggerUpdates() {
        assertFalse(UpdateChecker.isNewerRelease("android-latest", 1, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease("not-a-version", 1, "3.1.0"));
        assertFalse(UpdateChecker.isNewerRelease(null, 1, "3.1.0"));
    }
}
