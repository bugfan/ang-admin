package api

import (
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/bugfan/ang-admin/models"
	"github.com/bugfan/ang-admin/service"
	"github.com/bugfan/rest"
	"github.com/gin-gonic/gin"
	"github.com/go-xorm/xorm"
)

func init() {
	rest.Register(&models.WebvpnBase{}, &webvpnBaseHandler{}, rest.RouteTypeALL, nil, "webvpn-base")
	rest.Register(&models.WebvpnSite{}, &webvpnSiteHandler{}, rest.RouteTypeALL, nil, "webvpn-site")
}

// -------------------------------------------------------------
// 1. WebVPN 服务 (WebvpnBase) Handler
// -------------------------------------------------------------

type webvpnBaseHandler struct {
	Id          int64     `json:"id"`
	Name        string    `json:"name"`
	Hostname    string    `json:"hostname"`
	Port        string    `json:"port"`
	TLS         bool      `json:"tls"`
	H2          bool      `json:"h2"`
	Certificate string    `json:"certificate"`
	AuthId      int64     `json:"auth_id"`
	Rules          string    `json:"rules"`
	Fallback       string    `json:"fallback"`
	TLSFingerprint string    `json:"tls_fingerprint"`
	Status         int       `json:"status"`
	Remark      string    `json:"remark"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

func (h *webvpnBaseHandler) Before(g *gin.Context, x *xorm.Engine) bool {
	method := g.Request.Method
	if method == http.MethodPost || method == http.MethodPut || method == http.MethodPatch {
		h.Name = strings.TrimSpace(h.Name)
		if h.Name == "" && method == http.MethodPost {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "基础域名称不能为空",
			})
			return false
		}

		h.Hostname = strings.TrimSpace(h.Hostname)
		if h.Hostname == "" && method == http.MethodPost {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "泛域名不能为空",
			})
			return false
		}
		// 规范化通配符域名格式，如用户输入 example.com 或 webvpn.example.com，确保以 *. 开头
		if h.Hostname != "" && !strings.HasPrefix(h.Hostname, "*.") {
			if strings.HasPrefix(h.Hostname, "*") {
				h.Hostname = "*." + strings.TrimPrefix(h.Hostname, "*")
			} else {
				h.Hostname = "*." + h.Hostname
			}
		}

		if h.Port == "" && method == http.MethodPost {
			h.Port = "443"
		}

		if h.Fallback == "" && method == http.MethodPost {
			h.Fallback = "404"
		}

		normFP, ok := models.NormalizeTLSFingerprint(h.TLSFingerprint)
		if !ok {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "不支持的上游 TLS 指纹策略",
			})
			return false
		}
		if normFP == "" {
			normFP = models.TLSFingerprintMirror
		}
		h.TLSFingerprint = normFP
	}
	return true
}

func (h *webvpnBaseHandler) After(g *gin.Context, x *xorm.Engine, args ...interface{}) {
	method := g.Request.Method
	if method == http.MethodPost || method == http.MethodPut || method == http.MethodPatch || method == http.MethodDelete {
		service.SyncHTTPToCluster()
	}
}

func (h *webvpnBaseHandler) List(c *gin.Context) {
	var list []models.WebvpnBase
	p, total, err := QueryPaginated(c, new(models.WebvpnBase), &list, func(session *xorm.Session) {
		if name := strings.TrimSpace(c.Query("name")); name != "" {
			session.Where("name LIKE ?", "%"+name+"%")
		}
		if hostname := strings.TrimSpace(c.Query("hostname")); hostname != "" {
			session.Where("hostname LIKE ?", "%"+hostname+"%")
		}
	})
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"code":    1,
			"message": err.Error(),
		})
		return
	}

	// 统计关联的站点数量
	type WebvpnBaseVO struct {
		models.WebvpnBase
		RootBase           string `json:"root_base"`
		SiteCount          int64  `json:"site_count"`
		ProtectedSiteCount int64  `json:"protected_site_count"`
		HasAuth            bool   `json:"has_auth"`
	}

	resList := make([]WebvpnBaseVO, len(list))
	for i, dom := range list {
		count, _ := models.GetEngine().Where("base_id = ?", dom.Id).Count(new(models.WebvpnSite))
		pCount, _ := models.GetEngine().Where("base_id = ? AND is_protected = 1", dom.Id).Count(new(models.WebvpnSite))
		hasAuth := dom.AuthId > 0
		if dom.Rules != "" {
			hasAuth = strings.Contains(dom.Rules, `"auth"`) || strings.Contains(dom.Rules, `auth:`)
		}
		resList[i] = WebvpnBaseVO{
			WebvpnBase:         dom,
			RootBase:           strings.TrimPrefix(dom.Hostname, "*."),
			SiteCount:          count,
			ProtectedSiteCount: pCount,
			HasAuth:            hasAuth,
		}
	}

	if p.Enabled {
		c.JSON(http.StatusOK, PaginatedResponse(resList, total, p))
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "success",
		"data":    resList,
	})
}

// -------------------------------------------------------------
// 2. WebVPN 站点 (WebvpnSite) Handler
// -------------------------------------------------------------

type webvpnSiteHandler struct {
	Id              int64     `json:"id"`
	Name            string    `json:"name"`
	BaseId          int64     `json:"base_id"`
	Mode            string    `json:"mode"`
	TargetURL       string    `json:"target_url"`
	Prefix          string    `json:"prefix"`
	Hosts           string    `json:"hosts"`
	Replace         string    `json:"replace"`
	AllowedGroupIds string    `json:"allowed_group_ids"`
	IsProtected     int       `json:"is_protected"`
	TunnelId        int64     `json:"tunnel_id"`
	TunnelToken     string    `json:"tunnel_token"`
	TunnelType      string    `json:"tunnel_type"`
	TLSFingerprint  string    `json:"tls_fingerprint"`
	Status          int       `json:"status"`
	Remark          string    `json:"remark"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
}

func (h *webvpnSiteHandler) Before(g *gin.Context, x *xorm.Engine) bool {
	method := g.Request.Method
	if method == http.MethodPost || method == http.MethodPut || method == http.MethodPatch {
		h.Name = strings.TrimSpace(h.Name)
		if h.Name == "" && method == http.MethodPost {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "应用名称不能为空",
			})
			return false
		}

		if h.BaseId <= 0 && method == http.MethodPost {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "必须选择所属的基础域",
			})
			return false
		}

		h.TargetURL = strings.TrimSpace(h.TargetURL)
		if h.TargetURL == "" && method == http.MethodPost {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "目标地址不能为空",
			})
			return false
		}
		if h.TargetURL != "" && (!strings.HasPrefix(h.TargetURL, "http://") && !strings.HasPrefix(h.TargetURL, "https://")) {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "目标地址必须是以 http:// 或 https:// 开头的合法 URL",
			})
			return false
		}

		// 代理模式校验与默认值归一化
		h.Mode = strings.ToLower(strings.TrimSpace(h.Mode))
		if h.Mode == "" {
			h.Mode = models.WebvpnModeSubdomain
		}
		if h.Mode != models.WebvpnModeSubdomain && h.Mode != models.WebvpnModePath {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "代理模式仅支持 subdomain（子域名模式）或 path（目录模式）",
			})
			return false
		}

		// 标准 WebVPN 站点标识推导:
		//   subdomain 模式: s-<dashed-host>-<port> (http 为 c-)
		//   path 模式:      path-s-<dashed-host>-<port> (避免与同目标子域名站点 key 冲突)
		if h.TargetURL != "" {
			u, err := url.Parse(h.TargetURL)
			if err == nil {
				targetHost := u.Hostname()
				targetPort := u.Port()
				schemePrefix := "s-"
				if u.Scheme == "http" {
					schemePrefix = "c-"
					if targetPort == "" {
						targetPort = "80"
					}
				} else {
					if targetPort == "" {
						targetPort = "443"
					}
				}
				dashed := strings.ReplaceAll(strings.ReplaceAll(targetHost, "-", "--"), ".", "-")
				if h.Mode == models.WebvpnModePath {
					h.Prefix = fmt.Sprintf("path-%s%s-%s", schemePrefix, dashed, targetPort)
				} else {
					h.Prefix = fmt.Sprintf("%s%s-%s", schemePrefix, dashed, targetPort)
				}
			}
		}

		// 清洗关联域名列表 (Hosts)
		if h.Hosts != "" {
			var cleaned []string
			for _, line := range strings.Split(h.Hosts, "\n") {
				line = strings.TrimSpace(line)
				if line == "" {
					continue
				}
				if strings.Contains(line, "://") {
					if u, err := url.Parse(line); err == nil && u.Host != "" {
						// Keep scheme and host:port, but strip path
						line = u.Scheme + "://" + u.Host
					}
				} else {
					if idx := strings.Index(line, "/"); idx != -1 {
						line = line[:idx]
					}
					// (不再强行剥离端口，保留用户可能输入的非标准端口)
				}
				if line != "" {
					cleaned = append(cleaned, line)
				}
			}
			h.Hosts = strings.Join(cleaned, "\n")
		}

		if h.AllowedGroupIds == "" && method == http.MethodPost {
			h.AllowedGroupIds = "[]"
		}
		if h.Replace == "" && method == http.MethodPost {
			h.Replace = "{}"
		}

		normFP, ok := models.NormalizeTLSFingerprint(h.TLSFingerprint)
		if !ok {
			g.AbortWithStatusJSON(http.StatusOK, gin.H{
				"code":    1,
				"message": "不支持的上游 TLS 指纹策略",
			})
			return false
		}
		h.TLSFingerprint = normFP
	}
	return true
}

func (h *webvpnSiteHandler) After(g *gin.Context, x *xorm.Engine, args ...interface{}) {
	method := g.Request.Method
	if method == http.MethodPost || method == http.MethodPut || method == http.MethodPatch || method == http.MethodDelete {
		service.SyncHTTPToCluster()
	}
}

func (h *webvpnSiteHandler) List(c *gin.Context) {
	var list []models.WebvpnSite
	p, total, err := QueryPaginated(c, new(models.WebvpnSite), &list, func(session *xorm.Session) {
		if name := strings.TrimSpace(c.Query("name")); name != "" {
			session.Where("name LIKE ?", "%"+name+"%")
		}
		if domainIdStr := strings.TrimSpace(c.Query("base_id")); domainIdStr != "" {
			if sid, err := strconv.ParseInt(domainIdStr, 10, 64); err == nil && sid > 0 {
				session.Where("base_id = ?", sid)
			}
		}
		if mode := strings.ToLower(strings.TrimSpace(c.Query("mode"))); mode != "" {
			if mode == models.WebvpnModeSubdomain {
				session.Where("(mode = ? OR mode = '' OR mode IS NULL)", models.WebvpnModeSubdomain)
			} else if mode == models.WebvpnModePath {
				session.Where("mode = ?", models.WebvpnModePath)
			}
		}
	})
	if err != nil {
		c.JSON(http.StatusOK, gin.H{
			"code":    1,
			"message": err.Error(),
		})
		return
	}

	// 预加载 WebvpnBase 映射
	var domains []models.WebvpnBase
	_ = models.GetEngine().Find(&domains)
	domainMap := make(map[int64]models.WebvpnBase)
	for _, s := range domains {
		domainMap[s.Id] = s
	}

	type WebvpnSiteItemVO struct {
		models.WebvpnSite
		BaseName      string `json:"base_name"`
		BaseHostname  string `json:"base_hostname"`
		FullAccessURL string `json:"full_access_url"`
	}

	resList := make([]WebvpnSiteItemVO, len(list))
	for i, item := range list {
		item.Mode = item.EffectiveMode()
		vo := WebvpnSiteItemVO{WebvpnSite: item}

		// 优先从 WebvpnBase 关联
		if dom, ok := domainMap[item.BaseId]; ok {
			vo.BaseName = dom.Name
			vo.BaseHostname = dom.Hostname

			rootDomain := strings.TrimPrefix(dom.Hostname, "*.")
			isTLS := dom.TLS || dom.H2
			scheme := "http://"
			if isTLS {
				scheme = "https://"
			}
			portSuffix := ""
			if dom.Port != "" && ((isTLS && dom.Port != "443") || (!isTLS && dom.Port != "80")) {
				portSuffix = ":" + dom.Port
			}
			if item.Mode == models.WebvpnModePath {
				vo.FullAccessURL = fmt.Sprintf("%s%s%s%s%s", scheme, rootDomain, portSuffix, models.DefaultWebvpnPathPrefix, item.TargetURL)
			} else {
				vo.FullAccessURL = fmt.Sprintf("%s%s.%s%s", scheme, item.Prefix, rootDomain, portSuffix)
			}
		}
		resList[i] = vo
	}

	if p.Enabled {
		c.JSON(http.StatusOK, PaginatedResponse(resList, total, p))
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "success",
		"data":    resList,
	})
}
