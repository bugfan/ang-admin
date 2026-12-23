package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/bugfan/ang-admin/models"
	"github.com/bugfan/ang-admin/service"
	"github.com/gin-gonic/gin"
)

type paginatedResp struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    struct {
		List        []json.RawMessage `json:"list"`
		Total       int64             `json:"total"`
		PageSize    int               `json:"pageSize"`
		CurrentPage int               `json:"currentPage"`
	} `json:"data"`
}

func setupPaginationTestRouter(t *testing.T) (*gin.Engine, string) {
	t.Helper()
	gin.SetMode(gin.TestMode)

	dbPath := filepath.Join(t.TempDir(), "test_pagination.db")
	models.InitDB(dbPath)
	engine := models.GetEngine()

	// Seed 25 records for every listable model
	for i := 1; i <= 25; i++ {
		if _, err := engine.Insert(&models.AdminUser{
			Username:     fmt.Sprintf("admin_%02d", i),
			Password:     "hashed",
			Description:  "test",
			IsSuperAdmin: false,
		}); err != nil {
			t.Fatalf("seed admin_user %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.User{
			Username:   fmt.Sprintf("user_%02d", i),
			FullName:   fmt.Sprintf("User %02d", i),
			SourceType: "local",
			Status:     1,
			GroupIds:   "[1]",
		}); err != nil {
			t.Fatalf("seed user %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.UserGroup{
			Name:        fmt.Sprintf("group_%02d", i),
			Description: "desc",
		}); err != nil {
			t.Fatalf("seed user_group %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.Auth{
			Name:          fmt.Sprintf("auth_%02d", i),
			Title:         "Title",
			AuthMethodIds: "[1]",
		}); err != nil {
			t.Fatalf("seed auth %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.AuthMethod{
			Name:       fmt.Sprintf("method_%02d", i),
			Type:       "local",
			Enabled:    true,
			ConfigJSON: "{}",
		}); err != nil {
			t.Fatalf("seed auth_method %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.Rule{
			Name:  fmt.Sprintf("rule_%02d", i),
			Items: "[]",
		}); err != nil {
			t.Fatalf("seed rule %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.Certificate{
			CertId: fmt.Sprintf("cert_%02d", i),
			Type:   "STD",
			Source: "MANUAL",
		}); err != nil {
			t.Fatalf("seed cert %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.AcmeAccount{
			Name:     fmt.Sprintf("acme_%02d", i),
			Provider: "cloudflare",
			Email:    fmt.Sprintf("a%02d@example.com", i),
		}); err != nil {
			t.Fatalf("seed acme %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.Tunnel{
			Name: fmt.Sprintf("tunnel_%02d", i),
			Type: "TLS-TUNNEL",
			Port: fmt.Sprintf("%d", 8000+i),
		}); err != nil {
			t.Fatalf("seed tunnel %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.TunnelClient{
			Name:  fmt.Sprintf("client_%02d", i),
			Token: fmt.Sprintf("token_%02d", i),
		}); err != nil {
			t.Fatalf("seed tunnel_client %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.HttpProxy{
			Name:     fmt.Sprintf("http_%02d", i),
			Hostname: fmt.Sprintf("h%02d.example.com", i),
			Port:     "80",
		}); err != nil {
			t.Fatalf("seed http_proxy %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.WebvpnBase{
			Name:     fmt.Sprintf("base_%02d", i),
			Hostname: fmt.Sprintf("*.b%02d.example.com", i),
			Port:     "443",
			Status:   1,
		}); err != nil {
			t.Fatalf("seed webvpn_base %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.WebvpnSite{
			Name:      fmt.Sprintf("site_%02d", i),
			BaseId:    1,
			Mode:      "subdomain",
			TargetURL: fmt.Sprintf("https://s%02d.internal", i),
			Status:    1,
		}); err != nil {
			t.Fatalf("seed webvpn_site %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.SniProxy{
			Name: fmt.Sprintf("sni_%02d", i),
			SNI:  fmt.Sprintf("sni%02d.example.com", i),
			Port: "443",
		}); err != nil {
			t.Fatalf("seed sni_proxy %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.TcpProxy{
			Name: fmt.Sprintf("tcp_%02d", i),
			Port: fmt.Sprintf("%d", 9000+i),
		}); err != nil {
			t.Fatalf("seed tcp_proxy %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.DnsProxy{
			Name:    fmt.Sprintf("dns_%02d", i),
			Address: "0.0.0.0",
			Port:    fmt.Sprintf("%d", 5300+i),
		}); err != nil {
			t.Fatalf("seed dns_proxy %d: %v", i, err)
		}
		if _, err := engine.Insert(&models.UdpProxy{
			Name: fmt.Sprintf("udp_%02d", i),
			Port: fmt.Sprintf("%d", 7000+i),
		}); err != nil {
			t.Fatalf("seed udp_proxy %d: %v", i, err)
		}
	}

	// ClusterNode: use closed local port so PingNode returns immediately (connection refused)
	for i := 1; i <= 15; i++ {
		if _, err := engine.Insert(&models.ClusterNode{
			Name: fmt.Sprintf("node_%02d", i),
			Addr: "http://127.0.0.1:1",
		}); err != nil {
			t.Fatalf("seed cluster_node %d: %v", i, err)
		}
	}

	token, err := service.GenerateToken("admin", 3600_000_000_000)
	if err != nil {
		t.Fatalf("generate token: %v", err)
	}
	return SetupRouter(), token
}

func doGet(r *gin.Engine, token, url string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("Authorization", "Bearer "+token)
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestAllListEndpointsPagination(t *testing.T) {
	r, token := setupPaginationTestRouter(t)

	cases := []struct {
		endpoint      string
		expectedTotal int64
		legacyWrapped bool // true if non-paginated response is {code:0, data:[...]}
	}{
		{"/api/admin", 26, false},       // 1 default admin + 25 seeded
		{"/api/user", 25, true},         // 25 seeded
		{"/api/user-group", 26, true},   // 1 default + 25 seeded
		{"/api/auth", 25, false},        // 25 seeded
		{"/api/auth-method", 26, true},  // 1 default + 25 seeded
		{"/api/rule", 25, false},        // 25 seeded
		{"/api/certificate", 25, false}, // 25 seeded
		{"/api/acme-account", 25, false},
		{"/api/tunnel", 25, false},
		{"/api/tunnel-client", 25, false},
		{"/api/http-proxy", 25, false},
		{"/api/webvpn-base", 25, true},
		{"/api/webvpn-site", 25, true},
		{"/api/sni-proxy", 25, false},
		{"/api/tcp-proxy", 25, false},
		{"/api/dns-proxy", 25, false},
		{"/api/udp-proxy", 25, false},
		{"/api/cluster-node", 15, false},
	}

	for _, tc := range cases {
		t.Run(tc.endpoint, func(t *testing.T) {
			// 1. Page 1, size 10
			w1 := doGet(r, token, tc.endpoint+"?page=1&pageSize=10")
			if w1.Code != http.StatusOK {
				t.Fatalf("page 1 HTTP %d: %s", w1.Code, w1.Body.String())
			}
			var p1 paginatedResp
			if err := json.Unmarshal(w1.Body.Bytes(), &p1); err != nil {
				t.Fatalf("unmarshal page 1: %v (body=%s)", err, w1.Body.String())
			}
			if p1.Code != 0 || p1.Data.Total != tc.expectedTotal || len(p1.Data.List) != 10 || p1.Data.CurrentPage != 1 || p1.Data.PageSize != 10 {
				t.Fatalf("page 1 mismatch: got code=%d total=%d len=%d page=%d size=%d",
					p1.Code, p1.Data.Total, len(p1.Data.List), p1.Data.CurrentPage, p1.Data.PageSize)
			}

			// 2. Page 2, size 10 -> distinct records from page 1
			w2 := doGet(r, token, tc.endpoint+"?page=2&pageSize=10")
			var p2 paginatedResp
			if err := json.Unmarshal(w2.Body.Bytes(), &p2); err != nil {
				t.Fatalf("unmarshal page 2: %v", err)
			}
			expectedP2Len := 10
			if tc.expectedTotal < 20 {
				expectedP2Len = int(tc.expectedTotal - 10)
			}
			if len(p2.Data.List) != expectedP2Len || p2.Data.CurrentPage != 2 || p2.Data.Total != tc.expectedTotal {
				t.Fatalf("page 2 mismatch: got len=%d (want %d) page=%d total=%d",
					len(p2.Data.List), expectedP2Len, p2.Data.CurrentPage, p2.Data.Total)
			}
			if string(p1.Data.List[0]) == string(p2.Data.List[0]) {
				t.Fatalf("page 1 and page 2 returned identical first item!")
			}

			// 3. Out-of-range page (e.g. page=99) clamps to last page
			wLast := doGet(r, token, tc.endpoint+"?page=99&pageSize=10")
			var pLast paginatedResp
			if err := json.Unmarshal(wLast.Body.Bytes(), &pLast); err != nil {
				t.Fatalf("unmarshal clamped page: %v", err)
			}
			wantMaxPage := int((tc.expectedTotal + 9) / 10)
			if pLast.Data.CurrentPage != wantMaxPage || len(pLast.Data.List) == 0 {
				t.Fatalf("clamped page mismatch: got page=%d (want %d) len=%d",
					pLast.Data.CurrentPage, wantMaxPage, len(pLast.Data.List))
			}

			// 4. Legacy non-paginated call (dropdown compatibility) returns ALL rows
			wAll := doGet(r, token, tc.endpoint)
			if wAll.Code != http.StatusOK {
				t.Fatalf("unpaginated HTTP %d: %s", wAll.Code, wAll.Body.String())
			}
			if tc.legacyWrapped {
				var wrapped struct {
					Code int               `json:"code"`
					Data []json.RawMessage `json:"data"`
				}
				if err := json.Unmarshal(wAll.Body.Bytes(), &wrapped); err != nil {
					t.Fatalf("unmarshal unpaginated wrapped: %v", err)
				}
				if int64(len(wrapped.Data)) != tc.expectedTotal {
					t.Fatalf("unpaginated count=%d want %d", len(wrapped.Data), tc.expectedTotal)
				}
			} else {
				var arr []json.RawMessage
				if err := json.Unmarshal(wAll.Body.Bytes(), &arr); err != nil {
					t.Fatalf("unmarshal unpaginated array: %v", err)
				}
				if int64(len(arr)) != tc.expectedTotal {
					t.Fatalf("unpaginated count=%d want %d", len(arr), tc.expectedTotal)
				}
			}
		})
	}
}
