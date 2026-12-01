package app.alosic;

import java.net.InetAddress;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;

/** Merge system and DoH answers; prefer IPv4; drop fake-ip/bogon when a public address exists. */
final class AlosicAddressPolicy {

    private AlosicAddressPolicy() {}

    static boolean isUnusable(InetAddress address) {
        return isUnusable(address.getHostAddress());
    }

    static boolean isUnusable(String ip) {
        if (ip == null || ip.isEmpty()) return true;
        if (ip.contains(":")) {
            String lower = ip.toLowerCase();
            if ("::".equals(lower) || "::1".equals(lower)) return true;
            if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
            if (lower.startsWith("fe8") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
                return true;
            }
            return lower.startsWith("ff");
        }
        String[] parts = ip.split("\\.");
        if (parts.length != 4) return true;
        try {
            int a = Integer.parseInt(parts[0]);
            int b = Integer.parseInt(parts[1]);
            if (a == 0 || a == 10 || a == 127) return true;
            if (a == 169 && b == 254) return true;
            if (a == 172 && b >= 16 && b <= 31) return true;
            if (a == 192 && b == 168) return true;
            if (a == 198 && (b == 18 || b == 19)) return true;
            return a >= 224;
        } catch (NumberFormatException ignored) {
            return true;
        }
    }

    static List<InetAddress> merge(List<InetAddress> system, List<InetAddress> doh) {
        List<InetAddress> usableSystem = preferIpv4(filter(system, false));
        List<InetAddress> usableDoh = preferIpv4(filter(doh, false));
        List<InetAddress> merged = unique(concat(usableSystem, usableDoh));
        if (!merged.isEmpty()) return preferIpv4(merged);
        return preferIpv4(filter(system, true));
    }

    private static List<InetAddress> filter(List<InetAddress> input, boolean unusableOnly) {
        List<InetAddress> out = new ArrayList<>();
        if (input == null) return out;
        for (InetAddress address : input) {
            if (address == null) continue;
            boolean unusable = isUnusable(address);
            if (unusableOnly == unusable) out.add(address);
        }
        return out;
    }

    private static List<InetAddress> preferIpv4(List<InetAddress> input) {
        List<InetAddress> v4 = new ArrayList<>();
        List<InetAddress> v6 = new ArrayList<>();
        for (InetAddress address : input) {
            if (address.getAddress() != null && address.getAddress().length == 4) v4.add(address);
            else v6.add(address);
        }
        if (!v4.isEmpty()) {
            List<InetAddress> out = new ArrayList<>(v4);
            out.addAll(v6);
            return unique(out);
        }
        return unique(v6);
    }

    private static List<InetAddress> concat(List<InetAddress> a, List<InetAddress> b) {
        List<InetAddress> out = new ArrayList<>(a);
        out.addAll(b);
        return out;
    }

    private static List<InetAddress> unique(List<InetAddress> input) {
        LinkedHashSet<String> seen = new LinkedHashSet<>();
        List<InetAddress> out = new ArrayList<>();
        for (InetAddress address : input) {
            String key = address.getHostAddress();
            if (key != null && seen.add(key)) out.add(address);
        }
        return out;
    }
}
