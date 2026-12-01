package app.alosic;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.util.Iterator;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Callback;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * Native HTTP via OkHttp with {@link AlosicDns}. The request URL keeps the real
 * hostname so TLS SNI and certificate checks use api.deepseek.com (or whatever
 * Base URL the user set), never a raw IP.
 */
@CapacitorPlugin(name = "AlosicHttp")
public class AlosicHttpPlugin extends Plugin {

    private final OkHttpClient client = new OkHttpClient.Builder()
            .dns(new AlosicDns())
            .retryOnConnectionFailure(true)
            .pingInterval(20, TimeUnit.SECONDS)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .build();

    @PluginMethod
    public void fetch(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("invalid request");
            return;
        }
        if (!url.startsWith("https://") && !url.startsWith("http://")) {
            call.reject("only http(s) is allowed");
            return;
        }

        String method = call.getString("method", "GET");
        if (method == null || method.isEmpty()) method = "GET";
        method = method.toUpperCase();
        JSObject headerObj = call.getObject("headers", new JSObject());
        String body = call.getString("body");
        Integer timeoutValue = call.getInt("timeoutMs");
        int timeoutMs = timeoutValue == null || timeoutValue <= 0 ? 30_000 : timeoutValue;

        Request.Builder builder = new Request.Builder().url(url);
        String contentType = "application/json; charset=utf-8";
        if (headerObj != null) {
            Iterator<String> keys = headerObj.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                if (key == null) continue;
                if ("host".equalsIgnoreCase(key) || "connection".equalsIgnoreCase(key)) continue;
                String value = headerObj.getString(key);
                if (value == null) continue;
                if ("content-type".equalsIgnoreCase(key)) contentType = value;
                builder.addHeader(key, value);
            }
        }

        RequestBody requestBody = null;
        boolean allowsBody = !"GET".equals(method) && !"HEAD".equals(method);
        if (allowsBody && body != null) {
            requestBody = RequestBody.create(body, MediaType.parse(contentType));
        }
        builder.method(method, requestBody);

        OkHttpClient scoped = client.newBuilder()
                .callTimeout(timeoutMs, TimeUnit.MILLISECONDS)
                .readTimeout(Math.max(timeoutMs, 1_000), TimeUnit.MILLISECONDS)
                .writeTimeout(Math.max(Math.min(timeoutMs, 30_000), 1_000), TimeUnit.MILLISECONDS)
                .build();

        scoped.newCall(builder.build()).enqueue(new Callback() {
            @Override
            public void onFailure(Call okCall, IOException e) {
                JSObject ret = new JSObject();
                boolean aborted = isTimeout(e);
                ret.put("ok", false);
                ret.put("status", aborted ? 504 : 502);
                ret.put("body", publicMessage(e, aborted));
                ret.put("aborted", aborted);
                ret.put("network", true);
                call.resolve(ret);
            }

            @Override
            public void onResponse(Call okCall, Response response) {
                try {
                    ResponseBody responseBody = response.body();
                    String text = responseBody != null ? responseBody.string() : "";
                    JSObject ret = new JSObject();
                    ret.put("ok", response.isSuccessful());
                    ret.put("status", response.code());
                    ret.put("body", text);
                    call.resolve(ret);
                } catch (IOException e) {
                    JSObject ret = new JSObject();
                    ret.put("ok", false);
                    ret.put("status", 502);
                    ret.put("body", publicMessage(e, false));
                    ret.put("network", true);
                    call.resolve(ret);
                } finally {
                    response.close();
                }
            }
        });
    }

    private static boolean isTimeout(IOException error) {
        if (error instanceof SocketTimeoutException) return true;
        String message = error.getMessage() == null ? "" : error.getMessage();
        String name = error.getClass().getSimpleName();
        return message.contains("timeout") || message.contains("timed out") || "InterruptedIOException".equals(name);
    }

    private static String publicMessage(IOException error, boolean aborted) {
        if (aborted) return "请求超时，请稍后重试。";
        if (error instanceof UnknownHostException) {
            String message = error.getMessage();
            return message == null || message.isEmpty()
                    ? "Unable to resolve host: No address associated with hostname"
                    : message;
        }
        String message = error.getMessage();
        return message == null || message.isEmpty() ? error.getClass().getSimpleName() : message;
    }
}
