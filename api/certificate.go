package api

import (
	"fmt"
	"net/http"
	"time"

	"github.com/bugfan/ang-admin/models"
	"github.com/bugfan/ang-admin/service"
	"github.com/bugfan/rest"
	"github.com/gin-gonic/gin"
	"github.com/go-xorm/xorm"
)

func init() {
	rest.Register(&models.Certificate{}, &certHandler{}, rest.RouteTypeALL, nil, "certificate")
}

type certHandler struct {
	Id           int64     `json:"id"`
	CertId       string    `json:"cert_id"`
	Type         string    `json:"type"`
	KeyContent   string    `json:"key_content"`
	CertContent  string    `json:"cert_content"`
	IntermediateCert string `json:"intermediate_cert"`
	Remark       string    `json:"remark"`
	SubjectCN    string    `json:"subject_cn"`
	SANs         string    `json:"sans"`
	NotBefore    time.Time `json:"not_before"`
	NotAfter     time.Time `json:"not_after"`
	Issuer        string    `json:"issuer"`
	SerialNumber  string    `json:"serial_number"`
	Source        string    `json:"source"`
	AcmeAccountId int64     `json:"acme_account_id"`
	AcmeUseCname  bool      `json:"acme_use_cname"`
	AcmeIssueStatus string  `json:"acme_issue_status"`
	AcmeIssueError  string  `json:"acme_issue_error"`
	AutoRenew     bool      `json:"auto_renew"`
	RenewDays     int       `json:"renew_days"`
	Domains       string    `json:"domains"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (c *certHandler) Before(g *gin.Context, x *xorm.Engine) bool {
	// 1. Automatically parse certificate metadata before saving
	if g.Request.Method == http.MethodPost || g.Request.Method == http.MethodPut || g.Request.Method == http.MethodPatch {
		mCert := &models.Certificate{
			CertContent:      c.CertContent,
			IntermediateCert: c.IntermediateCert,
		}
		mCert.ParseCertInfo()
		c.SubjectCN = mCert.SubjectCN
		c.SANs = mCert.SANs
		c.NotBefore = mCert.NotBefore
		c.NotAfter = mCert.NotAfter
		c.Issuer = mCert.Issuer
		c.SerialNumber = mCert.SerialNumber
		if c.IntermediateCert == "" && mCert.IntermediateCert != "" {
			c.IntermediateCert = mCert.IntermediateCert
		}
	}

	// 2. Intercept deletion if certificate is referenced by active Tunnels
	if g.Request.Method == http.MethodDelete {
		idStr := g.Param("id")
		if idStr != "" {
			var mCert models.Certificate
			has, err := x.Id(idStr).Get(&mCert)
			if err == nil && has && mCert.CertId != "" {
				var count int64
				count, err = x.Where("certificate = ?", mCert.CertId).Count(new(models.Tunnel))
				if err == nil && count > 0 {
					var refTunnel models.Tunnel
					_, _ = x.Where("certificate = ?", mCert.CertId).Get(&refTunnel)
					g.JSON(http.StatusBadRequest, gin.H{
						"code":      1,
						"error_key": "certDeleteBlockedByTunnel",
						"details": gin.H{
							"certId": mCert.CertId,
							"port":   refTunnel.Port,
							"count":  count,
						},
						"message": "证书 '" + mCert.CertId + "' 正在被 Tunnel (端口: " + refTunnel.Port + ") 关联使用，无法删除！请先取消关联或删除对应 Tunnel。",
					})
					g.Abort()
					return false
				}
			}
		}
	}

	return true
}

func (c *certHandler) After(g *gin.Context, x *xorm.Engine, args ...interface{}) {
	if g.Request.Method == http.MethodPost || g.Request.Method == http.MethodPut || g.Request.Method == http.MethodPatch || g.Request.Method == http.MethodDelete {
		service.SyncCertificateToCluster()
	}
}


func (c *certHandler) List(ctx *gin.Context) {
	var certs []models.Certificate
	p, total, err := QueryPaginated(ctx, new(models.Certificate), &certs, func(session *xorm.Session) {
		if certId := ctx.Query("cert_id"); certId != "" {
			session.Where("cert_id LIKE ?", "%"+certId+"%")
		}
		if certType := ctx.Query("type"); certType != "" {
			session.Where("type = ?", certType)
		}
		if cn := ctx.Query("subject_cn"); cn != "" {
			session.Where("subject_cn LIKE ?", "%"+cn+"%")
		}
		if sans := ctx.Query("sans"); sans != "" {
			session.Where("sans LIKE ?", "%"+sans+"%")
		}
		if source := ctx.Query("source"); source != "" {
			session.Where("source = ?", source)
		}
	})
	if err != nil {
		ctx.JSON(http.StatusInternalServerError, gin.H{"code": 1, "message": "查询证书列表失败: " + err.Error()})
		return
	}

	resList := make([]certHandler, 0, len(certs))
	for _, item := range certs {
		resList = append(resList, certHandler{
			Id:               item.Id,
			CertId:           item.CertId,
			Type:             item.Type,
			KeyContent:       item.KeyContent,
			CertContent:      item.CertContent,
			IntermediateCert: item.IntermediateCert,
			Remark:           item.Remark,
			SubjectCN:        item.SubjectCN,
			SANs:             item.SANs,
			NotBefore:        item.NotBefore,
			NotAfter:         item.NotAfter,
			Issuer:           item.Issuer,
			SerialNumber:     item.SerialNumber,
			Source:           item.Source,
			AcmeAccountId:    item.AcmeAccountId,
			AcmeUseCname:     item.AcmeUseCname,
			AcmeIssueStatus:  item.AcmeIssueStatus,
			AcmeIssueError:   item.AcmeIssueError,
			AutoRenew:        item.AutoRenew,
			RenewDays:        item.RenewDays,
			Domains:          item.Domains,
			CreatedAt:        item.CreatedAt,
			UpdatedAt:        item.UpdatedAt,
		})
	}

	if p.Enabled {
		ctx.JSON(http.StatusOK, PaginatedResponse(resList, total, p))
		return
	}

	ctx.JSON(http.StatusOK, resList)
}

type GenerateCertRequest struct {
	CommonName string   `json:"common_name"`
	DNSNames   []string `json:"dns_names"`
	ValidDays  int      `json:"valid_days"`
}

func GenerateCertHandler(c *gin.Context) {
	var req GenerateCertRequest
	_ = c.ShouldBindJSON(&req)

	if req.CommonName == "" {
		if len(req.DNSNames) > 0 {
			req.CommonName = req.DNSNames[0]
		} else {
			req.CommonName = "example.com"
		}
	}
	if req.ValidDays <= 0 {
		req.ValidDays = 365
	}

	keyPEM, certPEM, caPEM, err := service.GenerateSelfSignedCert(req.CommonName, req.DNSNames, req.ValidDays)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 1, "message": "生成证书失败: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "success",
		"data": gin.H{
			"key_content":       keyPEM,
			"cert_content":      certPEM,
			"intermediate_cert": caPEM,
		},
	})
}

func IssueCertForIdHandler(c *gin.Context) {
	idStr := c.Param("id")
	if idStr == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 1, "message": "ID不能为空"})
		return
	}

	var certId int64
	fmt.Sscanf(idStr, "%d", &certId)

	err := service.TriggerAsyncIssueCertificateForId(certId)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 1, "message": err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "签发任务已提交后台执行",
	})
}
