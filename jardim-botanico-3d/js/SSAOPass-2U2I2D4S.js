import{a as le}from"./chunk-Q3PF6L64.js";import{a as Xe,b as Ye}from"./chunk-2EU27EGH.js";import{$ as Ae,Ba as Ge,D as Ie,E as Ee,F as ze,G as _e,H as Le,Q as Ke,R as je,Ua as Qe,V as ke,X as qe,ca as We,g as V,i as Ze,j as Re,k as ye,ka as $,l as Ve,la as ee,m as Oe,qa as Be,u as be,x as Ne}from"./chunk-HMSA5X5C.js";var ce=class{constructor(e=Math){this.grad3=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]],this.grad4=[[0,1,1,1],[0,1,1,-1],[0,1,-1,1],[0,1,-1,-1],[0,-1,1,1],[0,-1,1,-1],[0,-1,-1,1],[0,-1,-1,-1],[1,0,1,1],[1,0,1,-1],[1,0,-1,1],[1,0,-1,-1],[-1,0,1,1],[-1,0,1,-1],[-1,0,-1,1],[-1,0,-1,-1],[1,1,0,1],[1,1,0,-1],[1,-1,0,1],[1,-1,0,-1],[-1,1,0,1],[-1,1,0,-1],[-1,-1,0,1],[-1,-1,0,-1],[1,1,1,0],[1,1,-1,0],[1,-1,1,0],[1,-1,-1,0],[-1,1,1,0],[-1,1,-1,0],[-1,-1,1,0],[-1,-1,-1,0]],this.p=[];for(let t=0;t<256;t++)this.p[t]=Math.floor(e.random()*256);this.perm=[];for(let t=0;t<512;t++)this.perm[t]=this.p[t&255];this.simplex=[[0,1,2,3],[0,1,3,2],[0,0,0,0],[0,2,3,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,3,0],[0,2,1,3],[0,0,0,0],[0,3,1,2],[0,3,2,1],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,3,2,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[1,2,0,3],[0,0,0,0],[1,3,0,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,3,0,1],[2,3,1,0],[1,0,2,3],[1,0,3,2],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,3,1],[0,0,0,0],[2,1,3,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0],[2,0,1,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,0,1,2],[3,0,2,1],[0,0,0,0],[3,1,2,0],[2,1,0,3],[0,0,0,0],[0,0,0,0],[0,0,0,0],[3,1,0,2],[0,0,0,0],[3,2,0,1],[3,2,1,0]]}dot(e,t,i){return e[0]*t+e[1]*i}dot3(e,t,i,a){return e[0]*t+e[1]*i+e[2]*a}dot4(e,t,i,a,r){return e[0]*t+e[1]*i+e[2]*a+e[3]*r}noise(e,t){let i,a,r,o=.5*(Math.sqrt(3)-1),s=(e+t)*o,N=Math.floor(e+s),n=Math.floor(t+s),D=(3-Math.sqrt(3))/6,C=(N+n)*D,b=N-C,f=n-C,g=e-b,T=t-f,R,y;g>T?(R=1,y=0):(R=0,y=1);let p=g-R+D,d=T-y+D,u=g-1+2*D,M=T-1+2*D,x=N&255,S=n&255,w=this.perm[x+this.perm[S]]%12,l=this.perm[x+R+this.perm[S+y]]%12,c=this.perm[x+1+this.perm[S+1]]%12,h=.5-g*g-T*T;h<0?i=0:(h*=h,i=h*h*this.dot(this.grad3[w],g,T));let m=.5-p*p-d*d;m<0?a=0:(m*=m,a=m*m*this.dot(this.grad3[l],p,d));let P=.5-u*u-M*M;return P<0?r=0:(P*=P,r=P*P*this.dot(this.grad3[c],u,M)),70*(i+a+r)}noise3d(e,t,i){let a,r,o,s,n=(e+t+i)*.3333333333333333,D=Math.floor(e+n),C=Math.floor(t+n),b=Math.floor(i+n),f=1/6,g=(D+C+b)*f,T=D-g,R=C-g,y=b-g,p=e-T,d=t-R,u=i-y,M,x,S,w,l,c;p>=d?d>=u?(M=1,x=0,S=0,w=1,l=1,c=0):p>=u?(M=1,x=0,S=0,w=1,l=0,c=1):(M=0,x=0,S=1,w=1,l=0,c=1):d<u?(M=0,x=0,S=1,w=0,l=1,c=1):p<u?(M=0,x=1,S=0,w=0,l=1,c=1):(M=0,x=1,S=0,w=1,l=1,c=0);let h=p-M+f,m=d-x+f,P=u-S+f,I=p-w+2*f,z=d-l+2*f,_=u-c+2*f,L=p-1+3*f,K=d-1+3*f,v=u-1+3*f,U=D&255,F=C&255,Z=b&255,se=this.perm[U+this.perm[F+this.perm[Z]]]%12,re=this.perm[U+M+this.perm[F+x+this.perm[Z+S]]]%12,oe=this.perm[U+w+this.perm[F+l+this.perm[Z+c]]]%12,ne=this.perm[U+1+this.perm[F+1+this.perm[Z+1]]]%12,E=.6-p*p-d*d-u*u;E<0?a=0:(E*=E,a=E*E*this.dot3(this.grad3[se],p,d,u));let j=.6-h*h-m*m-P*P;j<0?r=0:(j*=j,r=j*j*this.dot3(this.grad3[re],h,m,P));let k=.6-I*I-z*z-_*_;k<0?o=0:(k*=k,o=k*k*this.dot3(this.grad3[oe],I,z,_));let A=.6-L*L-K*K-v*v;return A<0?s=0:(A*=A,s=A*A*this.dot3(this.grad3[ne],L,K,v)),32*(a+r+o+s)}noise4d(e,t,i,a){let r=this.grad4,o=this.simplex,s=this.perm,N=(Math.sqrt(5)-1)/4,n=(5-Math.sqrt(5))/20,D,C,b,f,g,T=(e+t+i+a)*N,R=Math.floor(e+T),y=Math.floor(t+T),p=Math.floor(i+T),d=Math.floor(a+T),u=(R+y+p+d)*n,M=R-u,x=y-u,S=p-u,w=d-u,l=e-M,c=t-x,h=i-S,m=a-w,P=l>c?32:0,I=l>h?16:0,z=c>h?8:0,_=l>m?4:0,L=c>m?2:0,K=h>m?1:0,v=P+I+z+_+L+K,U=o[v][0]>=3?1:0,F=o[v][1]>=3?1:0,Z=o[v][2]>=3?1:0,se=o[v][3]>=3?1:0,re=o[v][0]>=2?1:0,oe=o[v][1]>=2?1:0,ne=o[v][2]>=2?1:0,E=o[v][3]>=2?1:0,j=o[v][0]>=1?1:0,k=o[v][1]>=1?1:0,A=o[v][2]>=1?1:0,Fe=o[v][3]>=1?1:0,he=l-U+n,me=c-F+n,ue=h-Z+n,pe=m-se+n,de=l-re+2*n,fe=c-oe+2*n,ve=h-ne+2*n,ge=m-E+2*n,Me=l-j+3*n,xe=c-k+3*n,Se=h-A+3*n,De=m-Fe+3*n,Te=l-1+4*n,we=c-1+4*n,Pe=h-1+4*n,Ce=m-1+4*n,q=R&255,W=y&255,B=p&255,G=d&255,He=s[q+s[W+s[B+s[G]]]]%32,Je=s[q+U+s[W+F+s[B+Z+s[G+se]]]]%32,$e=s[q+re+s[W+oe+s[B+ne+s[G+E]]]]%32,et=s[q+j+s[W+k+s[B+A+s[G+Fe]]]]%32,tt=s[q+1+s[W+1+s[B+1+s[G+1]]]]%32,Q=.6-l*l-c*c-h*h-m*m;Q<0?D=0:(Q*=Q,D=Q*Q*this.dot4(r[He],l,c,h,m));let X=.6-he*he-me*me-ue*ue-pe*pe;X<0?C=0:(X*=X,C=X*X*this.dot4(r[Je],he,me,ue,pe));let Y=.6-de*de-fe*fe-ve*ve-ge*ge;Y<0?b=0:(Y*=Y,b=Y*Y*this.dot4(r[$e],de,fe,ve,ge));let H=.6-Me*Me-xe*xe-Se*Se-De*De;H<0?f=0:(H*=H,f=H*H*this.dot4(r[et],Me,xe,Se,De));let J=.6-Te*Te-we*we-Pe*Pe-Ce*Ce;return J<0?g=0:(J*=J,g=J*J*this.dot4(r[tt],Te,we,Pe,Ce)),27*(D+C+b+f+g)}};var te={name:"SSAOShader",defines:{PERSPECTIVE_CAMERA:1,KERNEL_SIZE:32},uniforms:{tNormal:{value:null},tDepth:{value:null},tNoise:{value:null},kernel:{value:null},cameraNear:{value:null},cameraFar:{value:null},resolution:{value:new je},cameraProjectionMatrix:{value:new Ae},cameraInverseProjectionMatrix:{value:new Ae},kernelRadius:{value:8},minDistance:{value:.005},maxDistance:{value:.05}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`
		uniform highp sampler2D tNormal;
		uniform highp sampler2D tDepth;
		uniform sampler2D tNoise;

		uniform vec3 kernel[ KERNEL_SIZE ];

		uniform vec2 resolution;

		uniform float cameraNear;
		uniform float cameraFar;
		uniform mat4 cameraProjectionMatrix;
		uniform mat4 cameraInverseProjectionMatrix;

		uniform float kernelRadius;
		uniform float minDistance; // avoid artifacts caused by neighbour fragments with minimal depth difference
		uniform float maxDistance; // avoid the influence of fragments which are too far away

		varying vec2 vUv;

		#include <packing>

		float getDepth( const in vec2 screenPosition ) {

			return texture2D( tDepth, screenPosition ).x;

		}

		float getLinearDepth( const in vec2 screenPosition ) {

			#if PERSPECTIVE_CAMERA == 1

				float fragCoordZ = texture2D( tDepth, screenPosition ).x;
				float viewZ = perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
				return viewZToOrthographicDepth( viewZ, cameraNear, cameraFar );

			#else

				return texture2D( tDepth, screenPosition ).x;

			#endif

		}

		float getViewZ( const in float depth ) {

			#if PERSPECTIVE_CAMERA == 1

				return perspectiveDepthToViewZ( depth, cameraNear, cameraFar );

			#else

				return orthographicDepthToViewZ( depth, cameraNear, cameraFar );

			#endif

		}

		vec3 getViewPosition( const in vec2 screenPosition, const in float depth, const in float viewZ ) {

			float clipW = cameraProjectionMatrix[2][3] * viewZ + cameraProjectionMatrix[3][3];

			vec4 clipPosition = vec4( ( vec3( screenPosition, depth ) - 0.5 ) * 2.0, 1.0 );

			clipPosition *= clipW; // unprojection.

			return ( cameraInverseProjectionMatrix * clipPosition ).xyz;

		}

		vec3 getViewNormal( const in vec2 screenPosition ) {

			return unpackRGBToNormal( texture2D( tNormal, screenPosition ).xyz );

		}

		void main() {

			float depth = getDepth( vUv );

			if ( depth == 1.0 ) {

				gl_FragColor = vec4( 1.0 ); // don't influence background
				
			} else {

				float viewZ = getViewZ( depth );

				vec3 viewPosition = getViewPosition( vUv, depth, viewZ );
				vec3 viewNormal = getViewNormal( vUv );

				vec2 noiseScale = vec2( resolution.x / 4.0, resolution.y / 4.0 );
				vec3 random = vec3( texture2D( tNoise, vUv * noiseScale ).r );

				// compute matrix used to reorient a kernel vector

				vec3 tangent = normalize( random - viewNormal * dot( random, viewNormal ) );
				vec3 bitangent = cross( viewNormal, tangent );
				mat3 kernelMatrix = mat3( tangent, bitangent, viewNormal );

				float occlusion = 0.0;

				for ( int i = 0; i < KERNEL_SIZE; i ++ ) {

					vec3 sampleVector = kernelMatrix * kernel[ i ]; // reorient sample vector in view space
					vec3 samplePoint = viewPosition + ( sampleVector * kernelRadius ); // calculate sample point

					vec4 samplePointNDC = cameraProjectionMatrix * vec4( samplePoint, 1.0 ); // project point and calculate NDC
					samplePointNDC /= samplePointNDC.w;

					vec2 samplePointUv = samplePointNDC.xy * 0.5 + 0.5; // compute uv coordinates

					float realDepth = getLinearDepth( samplePointUv ); // get linear depth from depth texture
					float sampleDepth = viewZToOrthographicDepth( samplePoint.z, cameraNear, cameraFar ); // compute linear depth of the sample view Z value
					float delta = sampleDepth - realDepth;

					if ( delta > minDistance && delta < maxDistance ) { // if fragment is before sample point, increase occlusion

						occlusion += 1.0;

					}

				}

				occlusion = clamp( occlusion / float( KERNEL_SIZE ), 0.0, 1.0 );

				gl_FragColor = vec4( vec3( 1.0 - occlusion ), 1.0 );

			}

		}`},ie={name:"SSAODepthShader",defines:{PERSPECTIVE_CAMERA:1},uniforms:{tDepth:{value:null},cameraNear:{value:null},cameraFar:{value:null}},vertexShader:`varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`uniform sampler2D tDepth;

		uniform float cameraNear;
		uniform float cameraFar;

		varying vec2 vUv;

		#include <packing>

		float getLinearDepth( const in vec2 screenPosition ) {

			#if PERSPECTIVE_CAMERA == 1

				float fragCoordZ = texture2D( tDepth, screenPosition ).x;
				float viewZ = perspectiveDepthToViewZ( fragCoordZ, cameraNear, cameraFar );
				return viewZToOrthographicDepth( viewZ, cameraNear, cameraFar );

			#else

				return texture2D( tDepth, screenPosition ).x;

			#endif

		}

		void main() {

			float depth = getLinearDepth( vUv );
			gl_FragColor = vec4( vec3( 1.0 - depth ), 1.0 );

		}`},ae={name:"SSAOBlurShader",uniforms:{tDiffuse:{value:null},resolution:{value:new je}},vertexShader:`varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`uniform sampler2D tDiffuse;

		uniform vec2 resolution;

		varying vec2 vUv;

		void main() {

			vec2 texelSize = ( 1.0 / resolution );
			float result = 0.0;

			for ( int i = - 2; i <= 2; i ++ ) {

				for ( int j = - 2; j <= 2; j ++ ) {

					vec2 offset = ( vec2( float( i ), float( j ) ) ) * texelSize;
					result += texture2D( tDiffuse, vUv + offset ).r;

				}

			}

			gl_FragColor = vec4( vec3( result / ( 5.0 * 5.0 ) ), 1.0 );

		}`};var Ue=class O extends Xe{constructor(e,t,i,a,r=32){super(),this.width=i!==void 0?i:512,this.height=a!==void 0?a:512,this.clear=!0,this.needsSwap=!1,this.camera=t,this.scene=e,this.kernelRadius=8,this.kernel=[],this.noiseTexture=null,this.output=0,this.minDistance=.005,this.maxDistance=.1,this._visibilityCache=new Map,this.generateSampleKernel(r),this.generateRandomKernelRotations();let o=new Be;o.format=_e,o.type=ze,this.normalRenderTarget=new ke(this.width,this.height,{minFilter:Ne,magFilter:Ne,type:Ee,depthTexture:o}),this.ssaoRenderTarget=new ke(this.width,this.height,{type:Ee}),this.blurRenderTarget=this.ssaoRenderTarget.clone(),this.ssaoMaterial=new ee({defines:Object.assign({},te.defines),uniforms:$.clone(te.uniforms),vertexShader:te.vertexShader,fragmentShader:te.fragmentShader,blending:V}),this.ssaoMaterial.defines.KERNEL_SIZE=r,this.ssaoMaterial.uniforms.tNormal.value=this.normalRenderTarget.texture,this.ssaoMaterial.uniforms.tDepth.value=this.normalRenderTarget.depthTexture,this.ssaoMaterial.uniforms.tNoise.value=this.noiseTexture,this.ssaoMaterial.uniforms.kernel.value=this.kernel,this.ssaoMaterial.uniforms.cameraNear.value=this.camera.near,this.ssaoMaterial.uniforms.cameraFar.value=this.camera.far,this.ssaoMaterial.uniforms.resolution.value.set(this.width,this.height),this.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(this.camera.projectionMatrixInverse),this.normalMaterial=new Qe,this.normalMaterial.blending=V,this.blurMaterial=new ee({defines:Object.assign({},ae.defines),uniforms:$.clone(ae.uniforms),vertexShader:ae.vertexShader,fragmentShader:ae.fragmentShader}),this.blurMaterial.uniforms.tDiffuse.value=this.ssaoRenderTarget.texture,this.blurMaterial.uniforms.resolution.value.set(this.width,this.height),this.depthRenderMaterial=new ee({defines:Object.assign({},ie.defines),uniforms:$.clone(ie.uniforms),vertexShader:ie.vertexShader,fragmentShader:ie.fragmentShader,blending:V}),this.depthRenderMaterial.uniforms.tDepth.value=this.normalRenderTarget.depthTexture,this.depthRenderMaterial.uniforms.cameraNear.value=this.camera.near,this.depthRenderMaterial.uniforms.cameraFar.value=this.camera.far,this.copyMaterial=new ee({uniforms:$.clone(le.uniforms),vertexShader:le.vertexShader,fragmentShader:le.fragmentShader,transparent:!0,depthTest:!1,depthWrite:!1,blendSrc:Oe,blendDst:ye,blendEquation:Re,blendSrcAlpha:Ve,blendDstAlpha:ye,blendEquationAlpha:Re}),this.fsQuad=new Ye(null),this.originalClearColor=new We}dispose(){this.normalRenderTarget.dispose(),this.ssaoRenderTarget.dispose(),this.blurRenderTarget.dispose(),this.normalMaterial.dispose(),this.blurMaterial.dispose(),this.copyMaterial.dispose(),this.depthRenderMaterial.dispose(),this.fsQuad.dispose()}render(e,t,i){switch(this.overrideVisibility(),this.renderOverride(e,this.normalMaterial,this.normalRenderTarget,7829503,1),this.restoreVisibility(),this.ssaoMaterial.uniforms.kernelRadius.value=this.kernelRadius,this.ssaoMaterial.uniforms.minDistance.value=this.minDistance,this.ssaoMaterial.uniforms.maxDistance.value=this.maxDistance,this.renderPass(e,this.ssaoMaterial,this.ssaoRenderTarget),this.renderPass(e,this.blurMaterial,this.blurRenderTarget),this.output){case O.OUTPUT.SSAO:this.copyMaterial.uniforms.tDiffuse.value=this.ssaoRenderTarget.texture,this.copyMaterial.blending=V,this.renderPass(e,this.copyMaterial,this.renderToScreen?null:i);break;case O.OUTPUT.Blur:this.copyMaterial.uniforms.tDiffuse.value=this.blurRenderTarget.texture,this.copyMaterial.blending=V,this.renderPass(e,this.copyMaterial,this.renderToScreen?null:i);break;case O.OUTPUT.Depth:this.renderPass(e,this.depthRenderMaterial,this.renderToScreen?null:i);break;case O.OUTPUT.Normal:this.copyMaterial.uniforms.tDiffuse.value=this.normalRenderTarget.texture,this.copyMaterial.blending=V,this.renderPass(e,this.copyMaterial,this.renderToScreen?null:i);break;case O.OUTPUT.Default:this.copyMaterial.uniforms.tDiffuse.value=this.blurRenderTarget.texture,this.copyMaterial.blending=Ze,this.renderPass(e,this.copyMaterial,this.renderToScreen?null:i);break;default:console.warn("THREE.SSAOPass: Unknown output type.")}}renderPass(e,t,i,a,r){e.getClearColor(this.originalClearColor);let o=e.getClearAlpha(),s=e.autoClear;e.setRenderTarget(i),e.autoClear=!1,a!=null&&(e.setClearColor(a),e.setClearAlpha(r||0),e.clear()),this.fsQuad.material=t,this.fsQuad.render(e),e.autoClear=s,e.setClearColor(this.originalClearColor),e.setClearAlpha(o)}renderOverride(e,t,i,a,r){e.getClearColor(this.originalClearColor);let o=e.getClearAlpha(),s=e.autoClear;e.setRenderTarget(i),e.autoClear=!1,a=t.clearColor||a,r=t.clearAlpha||r,a!=null&&(e.setClearColor(a),e.setClearAlpha(r||0),e.clear()),this.scene.overrideMaterial=t,e.render(this.scene,this.camera),this.scene.overrideMaterial=null,e.autoClear=s,e.setClearColor(this.originalClearColor),e.setClearAlpha(o)}setSize(e,t){this.width=e,this.height=t,this.ssaoRenderTarget.setSize(e,t),this.normalRenderTarget.setSize(e,t),this.blurRenderTarget.setSize(e,t),this.ssaoMaterial.uniforms.resolution.value.set(e,t),this.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix),this.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(this.camera.projectionMatrixInverse),this.blurMaterial.uniforms.resolution.value.set(e,t)}generateSampleKernel(e){let t=this.kernel;for(let i=0;i<e;i++){let a=new qe;a.x=Math.random()*2-1,a.y=Math.random()*2-1,a.z=Math.random(),a.normalize();let r=i/e;r=Ke.lerp(.1,1,r*r),a.multiplyScalar(r),t.push(a)}}generateRandomKernelRotations(){let i=new ce,a=16,r=new Float32Array(a);for(let o=0;o<a;o++){let s=Math.random()*2-1,N=Math.random()*2-1,n=0;r[o]=i.noise3d(s,N,n)}this.noiseTexture=new Ge(r,4,4,Le,Ie),this.noiseTexture.wrapS=be,this.noiseTexture.wrapT=be,this.noiseTexture.needsUpdate=!0}overrideVisibility(){let e=this.scene,t=this._visibilityCache;e.traverse(function(i){t.set(i,i.visible),(i.isPoints||i.isLine)&&(i.visible=!1)})}restoreVisibility(){let e=this.scene,t=this._visibilityCache;e.traverse(function(i){let a=t.get(i);i.visible=a}),t.clear()}};Ue.OUTPUT={Default:0,SSAO:1,Blur:2,Depth:3,Normal:4};export{Ue as SSAOPass};
