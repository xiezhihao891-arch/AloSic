package app.alosic;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.Dns;
import okhttp3.HttpUrl;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Resolves hosts with system DNS plus Ali / Tencent DoH. Requests still use the
 * original hostname so OkHttp sets SNI and verifies the certificate for that name.
 */
final class AlosicDns implements Dns {

    private static final class CacheEntry {
        final List<InetAddress> addresses;
        final long expiresAt;

        CacheEntry(List<InetAddress> addresses, long expiresAt) {
            this.addresses = addresses;
            this.expiresAt = expiresAt;
        }
    }

    private static final Dns BOOTSTRAP = hostname -> {
        if ("dns.alidns.com".equalsIgnoreCase(hostname)) {
            return addresses("223.5.5.5", "223.6.6.6");
        }
        if ("doh.pub".equalsIgnoreCase(hostname)) {
            return addresses("1.12.12.12", "120.53.53.53");
        }
        return Dns.SYSTEM.lookup(hostname);
    };

    private final OkHttpClient dohClient = new OkHttpClient.Builder()
            .dns(BOOTSTRAP)
            .followRedirects(false)
            .connectTimeout(3, TimeUnit.SECONDS)
            .readTimeout(3, TimeUnit.SECONDS)
            .writeTimeout(3, TimeUnit.SECONDS)
            .callTimeout(4, TimeUnit.SECONDS)
            .build();

    private final Map<String, CacheEntry> cache = new ConcurrentHashMap<>();

    @Override
    public List<InetAddress> lookup(String hostname) throws UnknownHostException {
        if (hostname == null || hostname.isEmpty()) {
            throw new UnknownHostException("Unable to resolve host \"\": No address associated with hostname");
        }
        if (isLiteralIp(hostname)) {
            return Collections.singletonList(InetAddress.getByName(hostname));
        }
        if ("dns.alidns.com".equalsIgnoreCase(hostname) || "doh.pub".equalsIgnoreCase(hostname)) {
            return BOOTSTRAP.lookup(hostname);
        }

        CacheEntry cached = cache.get(hostname.toLowerCase());
        long now = System.currentTimeMillis();
        if (cached != null && cached.expiresAt > now && !cached.addresses.isEmpty()) {
            return cached.addresses;
        }

        List<InetAddress> system = systemLookup(hostname);
        List<InetAddress> doh = dohLookup(hostname);
        List<InetAddress> merged = AlosicAddressPolicy.merge(system, doh);
        if (merged.isEmpty()) {
            throw new UnknownHostException(
                    "Unable to resolve host \"" + hostname + "\": No address associated with hostname");
        }
        cache.put(hostname.toLowerCase(), new CacheEntry(merged, now + 60_000L));
        return merged;
    }

    private static List<InetAddress> systemLookup(String hostname) {
        try {
            InetAddress[] all = InetAddress.getAllByName(hostname);
            List<InetAddress> list = new ArrayList<>();
            if (all != null) {
                Collections.addAll(list, all);
            }
            return list;
        } catch (UnknownHostException ignored) {
            return new ArrayList<>();
        }
    }

    private List<InetAddress> dohLookup(String hostname) {
        List<InetAddress> collected = Collections.synchronizedList(new ArrayList<>());
        long[] ttlMs = { 60_000L };
        CountDownLatch latch = new CountDownLatch(2);
        query(collected, ttlMs, latch, "https://dns.alidns.com/resolve", hostname);
        query(collected, ttlMs, latch, "https://doh.pub/resolve", hostname);
        try {
            latch.await(4, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {
            Thread.currentThread().interrupt();
        }
        return new ArrayList<>(collected);
    }

    private void query(List<InetAddress> collected, long[] ttlMs, CountDownLatch latch, String endpoint, String hostname) {
        HttpUrl url = HttpUrl.parse(endpoint);
        if (url == null) {
            latch.countDown();
            return;
        }
        HttpUrl target = url.newBuilder()
                .addQueryParameter("name", hostname)
                .addQueryParameter("type", "A")
                .build();
        Request request = new Request.Builder()
                .url(target)
                .header("Accept", "application/dns-json")
                .header("User-Agent", "AloSic/0.4.3")
                .get()
                .build();
        dohClient.newCall(request).enqueue(new Callback() {
            @Override
            public void onFailure(Call call, IOException e) {
                latch.countDown();
            }

            @Override
            public void onResponse(Call call, Response response) {
                try {
                    ResponseBody body = response.body();
                    if (!response.isSuccessful() || body == null) return;
                    JSONObject json = new JSONObject(body.string());
                    JSONArray answers = json.optJSONArray("Answer");
                    if (answers == null) return;
                    for (int i = 0; i < answers.length(); i++) {
                        JSONObject answer = answers.optJSONObject(i);
                        if (answer == null) continue;
                        int type = answer.optInt("type", -1);
                        String data = answer.optString("data", "").replaceAll("\\.$", "");
                        if (type != 1 || data.isEmpty()) continue;
                        try {
                            collected.add(InetAddress.getByName(data));
                            int ttl = answer.optInt("TTL", answer.optInt("ttl", 60));
                            if (ttl > 0) {
                                long ms = Math.max(30_000L, Math.min(300_000L, ttl * 1000L));
                                synchronized (ttlMs) {
                                    ttlMs[0] = Math.min(ttlMs[0], ms);
                                }
                            }
                        } catch (UnknownHostException ignored) {
                            // not a literal A record
                        }
                    }
                } catch (Exception ignored) {
                    // skip this resolver
                } finally {
                    response.close();
                    latch.countDown();
                }
            }
        });
    }

    private static boolean isLiteralIp(String hostname) {
        if (hostname.indexOf(':') >= 0) return true;
        String[] parts = hostname.split("\\.");
        if (parts.length != 4) return false;
        for (String part : parts) {
            try {
                int n = Integer.parseInt(part);
                if (n < 0 || n > 255) return false;
            } catch (NumberFormatException e) {
                return false;
            }
        }
        return true;
    }

    private static List<InetAddress> addresses(String... ips) throws UnknownHostException {
        List<InetAddress> list = new ArrayList<>();
        for (String ip : ips) {
            list.add(InetAddress.getByName(ip));
        }
        return list;
    }
}
